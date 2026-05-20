"""
server.py  --  Flask API server for PQC alignment pipeline

Endpoints:
  POST /analyze
    - Accepts multipart/form-data with fields:
        front  (file, optional)
        back   (file, optional)
    - At least one of front/back must be provided
    - Returns JSON with alignment results + base64-encoded overlay images

  GET /health
    - Returns {"status": "ok"}
"""

import base64
import io
import logging
import math
import time
import traceback
from pathlib import Path

import cv2
import numpy as np
from flask import Flask, jsonify, request
from flask_cors import CORS

# ── Import pipeline helpers from quick_test ──────────────────────────────────
from quick_test import (
    BOX_FEATURES,
    BLUEPRINTS_DIR,
    DXF_DIR,
    IMAGE_EXTS,
    collect_images,
    compute_M_cad2edge,
    compute_M_dxf2bp,
    draw_feature_verification,
    get_holes_for_view,
    parse_dxf_circles,
    preprocess_cad,
    preprocess_real,
    verify_box_features,
    verify_holes,
)
from cad_image_alignment import match_best_template

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)  # allow requests from the Expo dev server / any origin

# ── Pre-load all blueprints once at startup ───────────────────────────────────
TEMPLATES: list[tuple[str, np.ndarray]] = []

def _load_templates():
    global TEMPLATES
    if not BLUEPRINTS_DIR.exists():
        logger.error(f"Blueprints folder not found: {BLUEPRINTS_DIR.resolve()}")
        return
    for bp in collect_images(BLUEPRINTS_DIR):
        try:
            edges = preprocess_cad(bp)
            TEMPLATES.append((bp.stem, edges))
            logger.info(f"Loaded blueprint: {bp.name}  ({np.count_nonzero(edges)} edge px)")
        except Exception as e:
            logger.error(f"Failed to load blueprint {bp.name}: {e}")
    logger.info(f"Templates ready: {[t[0] for t in TEMPLATES]}")

_load_templates()


# ── Helpers ───────────────────────────────────────────────────────────────────

def _ndarray_to_b64(img: np.ndarray) -> str:
    """Encode a grayscale or BGR numpy array to a base64 PNG string."""
    success, buf = cv2.imencode(".png", img)
    if not success:
        raise RuntimeError("cv2.imencode failed")
    return base64.b64encode(buf.tobytes()).decode("utf-8")


def _file_to_ndarray(file_storage) -> np.ndarray:
    """Convert a Flask FileStorage object to a grayscale numpy array."""
    data = np.frombuffer(file_storage.read(), dtype=np.uint8)
    img = cv2.imdecode(data, cv2.IMREAD_GRAYSCALE)
    if img is None:
        raise ValueError(f"Could not decode image: {file_storage.filename}")
    return img


def _run_pipeline(real_gray: np.ndarray, side_label: str) -> dict:
    """
    Run the full alignment + feature verification pipeline on one image.
    Returns a dict with all result fields.
    """
    t0 = time.time()

    real_edges, mask = preprocess_real(real_gray)

    if not TEMPLATES:
        return {"error": "No blueprints loaded on server"}

    matches = match_best_template(TEMPLATES, real_edges)
    best = matches[0]

    # Build edge overlay: red = aligned CAD, green = real edges (kept for reference)
    overlay_bgr = np.zeros((*real_edges.shape, 3), dtype=np.uint8)
    overlay_bgr[:, :, 2] = best.result.aligned_image   # red channel
    overlay_bgr[:, :, 1] = real_edges                  # green channel

    # ── Feature / hole verification ──────────────────────────────────────────
    name_lower = best.name.lower()
    if "front" in name_lower or "top" in name_lower:
        view = "front"
    elif "rear" in name_lower or "back" in name_lower:
        view = "rear"
    else:
        view = None

    dxf_path = DXF_DIR / f"{best.name}.dxf"
    blueprint_path = None
    for ext in IMAGE_EXTS:
        c = BLUEPRINTS_DIR / f"{best.name}{ext}"
        if c.exists():
            blueprint_path = c
            break

    feature_results = []
    verification_b64 = None

    if view and dxf_path.exists() and blueprint_path:
        M_dxf2bp, scale_px_per_mm = compute_M_dxf2bp(blueprint_path)
        cad_edges_for_bp = preprocess_cad(blueprint_path)
        M_cad2edge = compute_M_cad2edge(cad_edges_for_bp, real_edges.shape)
        M_align = best.result.transform_matrix

        is_box = "box" in best.name.lower()

        if is_box:
            features = BOX_FEATURES.get(best.name, [])
            if features:
                raw = verify_box_features(
                    real_gray=real_gray,
                    features=features,
                    M_dxf2bp=M_dxf2bp,
                    M_cad2edge=M_cad2edge,
                    M_align=M_align,
                    scale_px_per_mm=scale_px_per_mm,
                )
                feature_results = raw
        else:
            circles = parse_dxf_circles(dxf_path)
            holes = get_holes_for_view(circles, view)
            raw = verify_holes(
                real_gray=real_gray,
                holes_dxf=holes,
                M_dxf2bp=M_dxf2bp,
                M_cad2edge=M_cad2edge,
                M_align=M_align,
                scale_px_per_mm=scale_px_per_mm,
            )
            feature_results = raw

        if feature_results:
            # draw_feature_verification expects a grayscale image internally
            # but we want the output to look like the desktop output:
            # actual photo (grayscale rendered as BGR) with coloured annotations
            vis = draw_feature_verification(
                real_gray, feature_results,
                title=f"{side_label} -> {best.name}"
            )
            verification_b64 = _ndarray_to_b64(vis)

    found_count   = sum(1 for r in feature_results if r["found"])
    missing_count = len(feature_results) - found_count

    # Serialise feature results (strip numpy types)
    serialised_features = []
    for r in feature_results:
        entry = {
            "idx":   int(r["idx"]),
            "kind":  r["kind"],
            "found": bool(r["found"]),
            "ratio": round(float(r["ratio"]), 3),
            "label": r.get("label") or f"#{r['idx']}",
        }
        if r["kind"] == "circle":
            entry.update({"cx_px": int(r["cx_px"]), "cy_px": int(r["cy_px"]), "r_px": int(r["r_px"])})
        else:
            entry.update({
                "x1_px": int(r["x1_px"]), "y1_px": int(r["y1_px"]),
                "x2_px": int(r["x2_px"]), "y2_px": int(r["y2_px"]),
            })
        serialised_features.append(entry)

    elapsed = round(time.time() - t0, 3)

    return {
        "identified":       best.result.identified,
        "matched_template": best.name,
        "alignment_score":  round(best.result.alignment_score * 100, 2),
        "coverage":         round(best.result.coverage * 100, 2),
        "strategy":         best.result.strategy,
        "high_confidence":  best.result.high_confidence,
        "inlier_ratio":     round(best.result.inlier_ratio * 100, 2) if best.result.inlier_ratio else None,
        "features_found":   found_count,
        "features_total":   len(feature_results),
        "features_missing": missing_count,
        "features":         serialised_features,
        "proc_time_s":      elapsed,
        # base64-encoded PNG images
        "overlay_b64":        _ndarray_to_b64(overlay_bgr),
        "verification_b64":   verification_b64,
        # ranked alternatives
        "all_matches": [
            {
                "name":            m.name,
                "rank":            m.rank,
                "coverage":        round(m.result.coverage * 100, 2),
                "alignment_score": round(m.result.alignment_score * 100, 2),
                "strategy":        m.result.strategy,
            }
            for m in matches
        ],
    }


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return jsonify({
        "status": "ok",
        "templates_loaded": [t[0] for t in TEMPLATES],
    })


@app.post("/analyze")
def analyze():
    front_file = request.files.get("front")
    back_file  = request.files.get("back")

    if not front_file and not back_file:
        return jsonify({"error": "Provide at least one image (front or back)"}), 400

    response = {}

    if front_file:
        try:
            img = _file_to_ndarray(front_file)
            response["front"] = _run_pipeline(img, "FRONT")
        except Exception:
            logger.error(traceback.format_exc())
            response["front"] = {"error": traceback.format_exc().splitlines()[-1]}

    if back_file:
        try:
            img = _file_to_ndarray(back_file)
            response["back"] = _run_pipeline(img, "BACK")
        except Exception:
            logger.error(traceback.format_exc())
            response["back"] = {"error": traceback.format_exc().splitlines()[-1]}

    return jsonify(response)


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    # 0.0.0.0 so the phone on the same Wi-Fi can reach it
    app.run(host="0.0.0.0", port=5000, debug=False)
