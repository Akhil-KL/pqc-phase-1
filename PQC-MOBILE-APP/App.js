import { useState, useEffect, useRef } from 'react'
import {
  ScrollView, View, Text, StyleSheet,
  TouchableOpacity, Image, ActivityIndicator,
  SafeAreaView, StatusBar, Animated, Easing,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'

// ── Server config ─────────────────────────────────────────────────────────────
const SERVER_IP   = '10.129.23.244'
const SERVER_PORT = '5000'
const API_BASE    = `http://${SERVER_IP}:${SERVER_PORT}`
const DEMO_MODE   = false

const C = {
  bg:       '#F0F4F8',
  card:     '#FFFFFF',
  navy:     '#1E293B',
  navy2:    '#334155',
  orange:   '#E85D04',
  sky:      '#0EA5E9',
  green:    '#16A34A',
  red:      '#DC2626',
  amber:    '#D97706',
  border:   '#CBD5E1',
  muted:    '#64748B',
  mutedLt:  '#94A3B8',
  slate:    '#475569',
  inputBg:  '#F8FAFC',
  divider:  '#E2E8F0',
  text:     '#0F172A',
}

// ── Animated upload slot with pulse ──────────────────────────────────────────
function ImageSlot({ uri, onPick, onClear }) {
  const pulse = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (uri) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.04, duration: 900, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
        Animated.timing(pulse, { toValue: 1,    duration: 900, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [uri])

  const fadeIn = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!uri) { fadeIn.setValue(0); return }
    Animated.timing(fadeIn, { toValue: 1, duration: 350, useNativeDriver: true }).start()
  }, [uri])

  if (!uri) {
    return (
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <TouchableOpacity style={s.uploadBox} onPress={onPick} activeOpacity={0.7}>
          <View style={s.uploadIconWrap}>
            <Text style={s.uploadPlus}>+</Text>
          </View>
          <Text style={s.uploadTxt}>Tap to upload</Text>
          <Text style={s.uploadSub}>PNG · JPG</Text>
        </TouchableOpacity>
      </Animated.View>
    )
  }
  return (
    <Animated.View style={[s.previewBox, { opacity: fadeIn }]}>
      <Image source={{ uri }} style={s.previewImg} resizeMode="cover" />
      <View style={s.previewOverlay}>
        <View style={s.previewBadge}><Text style={s.previewBadgeTxt}>✓ LOADED</Text></View>
      </View>
      <TouchableOpacity style={s.clearBtn} onPress={onClear}>
        <Text style={s.clearBtnTxt}>✕</Text>
      </TouchableOpacity>
    </Animated.View>
  )
}

// ── Scanning animation shown while processing ─────────────────────────────────
function ScanningAnimation() {
  const scanY   = useRef(new Animated.Value(0)).current
  const opacity = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }).start()
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanY, { toValue: 1, duration: 1400, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
        Animated.timing(scanY, { toValue: 0, duration: 1400, useNativeDriver: true, easing: Easing.inOut(Easing.quad) }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [])

  const translateY = scanY.interpolate({ inputRange: [0, 1], outputRange: [0, 180] })

  return (
    <Animated.View style={[s.scanBox, { opacity }]}>
      {/* Grid lines */}
      {[0,1,2,3,4].map(i => (
        <View key={`h${i}`} style={[s.gridLine, { top: `${i * 25}%`, width: '100%', height: 1 }]} />
      ))}
      {[0,1,2,3,4].map(i => (
        <View key={`v${i}`} style={[s.gridLine, { left: `${i * 25}%`, height: '100%', width: 1 }]} />
      ))}
      {/* Corner brackets */}
      <View style={[s.corner, { top: 8, left: 8, borderTopWidth: 2, borderLeftWidth: 2 }]} />
      <View style={[s.corner, { top: 8, right: 8, borderTopWidth: 2, borderRightWidth: 2 }]} />
      <View style={[s.corner, { bottom: 8, left: 8, borderBottomWidth: 2, borderLeftWidth: 2 }]} />
      <View style={[s.corner, { bottom: 8, right: 8, borderBottomWidth: 2, borderRightWidth: 2 }]} />
      {/* Scan line */}
      <Animated.View style={[s.scanLine, { transform: [{ translateY }] }]} />
      {/* Label */}
      <View style={s.scanLabelWrap}>
        <ActivityIndicator color={C.orange} size="small" style={{ marginRight: 8 }} />
        <Text style={s.scanLabel}>ANALYSING...</Text>
      </View>
    </Animated.View>
  )
}

// ── Output image with fade-in ─────────────────────────────────────────────────
function ResultImage({ b64 }) {
  const fadeIn = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 500, useNativeDriver: true }).start()
  }, [b64])
  return (
    <Animated.View style={{ opacity: fadeIn, width: '100%' }}>
      <Image
        source={{ uri: `data:image/png;base64,${b64}` }}
        style={s.resultImg}
        resizeMode="contain"
      />
    </Animated.View>
  )
}

// ── Empty output placeholder ──────────────────────────────────────────────────
function EmptyOutput() {
  const pulse = useRef(new Animated.Value(0.5)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1,   duration: 1200, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 1200, useNativeDriver: true }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [])
  return (
    <View style={s.emptyOutput}>
      {/* Dashed circle */}
      <Animated.View style={[s.emptyCircle, { opacity: pulse }]}>
        <Text style={s.emptyIcon}>⊙</Text>
      </Animated.View>
      <Text style={s.emptyTitle}>AWAITING INPUT</Text>
      <Text style={s.emptySub}>Upload an image and tap{'\n'}RUN CHECK to see results</Text>
      {/* Step hints */}
      <View style={s.stepsRow}>
        <View style={s.step}><Text style={s.stepNum}>1</Text><Text style={s.stepTxt}>Upload</Text></View>
        <View style={s.stepArrow}><Text style={{ color: C.mutedLt }}>→</Text></View>
        <View style={s.step}><Text style={s.stepNum}>2</Text><Text style={s.stepTxt}>Analyse</Text></View>
        <View style={s.stepArrow}><Text style={{ color: C.mutedLt }}>→</Text></View>
        <View style={s.step}><Text style={s.stepNum}>3</Text><Text style={s.stepTxt}>Results</Text></View>
      </View>
    </View>
  )
}

// ── Other small helpers ───────────────────────────────────────────────────────
function Card({ title, accent, children }) {
  return (
    <View style={[s.card, { borderTopColor: accent }]}>
      <View style={s.cardHdr}><Text style={s.cardHdrTxt}>{title}</Text></View>
      <View style={s.cardBody}>{children}</View>
    </View>
  )
}
function SlotLabel({ children }) {
  return <Text style={s.slotLbl}>{children}</Text>
}
function StatBar({ label, value }) {
  const pct   = value ?? 0
  const color = pct >= 90 ? C.green : pct >= 70 ? C.amber : C.red
  const anim  = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(anim, { toValue: pct, duration: 800, useNativeDriver: false, easing: Easing.out(Easing.quad) }).start()
  }, [value])
  const width = anim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] })
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <Text style={{ color: C.muted, fontSize: 10, fontFamily: 'Courier', letterSpacing: 1 }}>{label}</Text>
        <Text style={{ color, fontSize: 13, fontWeight: '700' }}>{value != null ? `${value}%` : '—'}</Text>
      </View>
      <View style={{ height: 8, backgroundColor: C.divider, borderRadius: 999, overflow: 'hidden' }}>
        {value != null && <Animated.View style={{ height: '100%', width, backgroundColor: color, borderRadius: 999 }} />}
      </View>
    </View>
  )
}
function LegRow({ color, label, desc }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
      <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ color: C.slate, fontSize: 12, flex: 1 }}><Text style={{ fontWeight: '700' }}>{label}</Text> — {desc}</Text>
    </View>
  )
}
function DRow({ label, value, color }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: C.divider }}>
      <Text style={{ color: C.mutedLt, fontSize: 10, fontFamily: 'Courier', letterSpacing: 1 }}>{label}</Text>
      <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{value}</Text>
    </View>
  )
}

function FeaturePanel({ title, accent, sideResult }) {
  const hasResult  = !!sideResult && !sideResult.error
  const features   = sideResult?.features ?? []
  const foundCount = sideResult?.features_found ?? 0
  const totalCount = sideResult?.features_total ?? 0
  return (
    <View style={[s.card, { borderTopColor: accent, marginBottom: 16 }]}>
      <View style={s.cardHdr}>
        <Text style={s.cardHdrTxt}>{title}</Text>
        <View style={hasResult ? s.okBadge : s.waitBadge}>
          <Text style={hasResult ? s.okTxt : s.waitTxt}>{hasResult ? `${foundCount}/${totalCount} OK` : 'AWAITING'}</Text>
        </View>
      </View>
      <View style={{ margin: 16, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: C.border, minHeight: 80, alignItems: 'center', justifyContent: 'center', backgroundColor: C.inputBg }}>
        {sideResult?.verification_b64
          ? <ResultImage b64={sideResult.verification_b64} />
          : <Text style={s.placeholder}>{hasResult ? 'No verification image' : 'Awaiting processing'}</Text>
        }
      </View>
      <View style={s.cardBody}>
        {sideResult?.error && <Text style={{ color: C.red, fontSize: 11, marginBottom: 8 }}>Error: {sideResult.error}</Text>}
        <View style={{ flexDirection: 'row', paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: C.divider, marginBottom: 2 }}>
          {['FEATURE', 'KIND', 'STATUS', 'RATIO'].map((h, i) => (
            <Text key={h} style={[{ color: C.mutedLt, fontSize: 9, fontFamily: 'Courier', letterSpacing: 1 }, i === 0 ? { flex: 2 } : { flex: 1, textAlign: 'center' }]}>{h}</Text>
          ))}
        </View>
        {features.length > 0
          ? features.map((f) => (
              <View key={`${f.idx}-${f.kind}`} style={{ flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                <Text style={{ flex: 2, fontSize: 11, color: C.slate }}>{f.label}</Text>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 11, color: C.muted }}>{f.kind}</Text>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: f.found ? C.green : C.red }}>{f.found ? 'FOUND' : 'MISS'}</Text>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 11, color: C.slate }}>{f.ratio}</Text>
              </View>
            ))
          : <Text style={{ color: C.mutedLt, fontSize: 11, textAlign: 'center', paddingVertical: 12 }}>{hasResult ? 'No features defined' : '—'}</Text>
        }
      </View>
    </View>
  )
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [frontUri,   setFrontUri]   = useState(null)
  const [backUri,    setBackUri]    = useState(null)
  const [processing, setProcessing] = useState(false)
  const [results,    setResults]    = useState(null)
  const [error,      setError]      = useState(null)
  const [serverOk,   setServerOk]   = useState(null)

  useEffect(() => {
    if (DEMO_MODE) { setServerOk(true); return }
    fetch(`${API_BASE}/health`).then(r => setServerOk(r.ok)).catch(() => setServerOk(false))
  }, [])

  const pick = async (side) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    if (!res.canceled) {
      const uri = res.assets[0].uri
      side === 'front' ? setFrontUri(uri) : setBackUri(uri)
    }
  }

  const runCheck = async () => {
    if (!frontUri && !backUri) return
    setProcessing(true); setResults(null); setError(null)
    if (DEMO_MODE) {
      await new Promise(r => setTimeout(r, 2000))
      setResults({ front: { identified: true, matched_template: 'circular_top', alignment_score: 94.7, coverage: 89.3, strategy: 'homography', high_confidence: true, inlier_ratio: 12.6, features_found: 3, features_total: 3, features_missing: 0, proc_time_s: 1.247, overlay_b64: null, verification_b64: null, features: [] } })
      setProcessing(false); return
    }
    try {
      const health = await fetch(`${API_BASE}/health`).catch(() => null)
      if (!health?.ok) throw new Error(`Cannot reach server at ${API_BASE} — check SERVER_IP and that python server.py is running`)
      const form = new FormData()
      if (frontUri) {
        const name = frontUri.split('/').pop()
        const ext  = (name.split('.').pop() || 'jpg').toLowerCase()
        form.append('front', { uri: frontUri, name, type: ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png' })
      }
      if (backUri) {
        const name = backUri.split('/').pop()
        const ext  = (name.split('.').pop() || 'jpg').toLowerCase()
        form.append('back', { uri: backUri, name, type: ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png' })
      }
      const resp = await fetch(`${API_BASE}/analyze`, { method: 'POST', body: form })
      if (!resp.ok) throw new Error(`Server error ${resp.status}: ${await resp.text()}`)
      const data = await resp.json()
      if (!data.front && !data.back) throw new Error('Server returned empty response')
      setResults(data)
    } catch (e) {
      console.error('[PQC]', e)
      setError(e.message || 'Unknown error')
    } finally {
      setProcessing(false)
    }
  }

  const reset = () => { setFrontUri(null); setBackUri(null); setResults(null); setError(null) }
  const primary = results?.front ?? results?.back ?? null

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.navy} />
      <View style={s.nav}>
        <View style={s.navLeft}>
          <View style={s.navIcon}><Text style={s.navIconTxt}>PQC</Text></View>
          <View>
            <Text style={s.navTitle}>PQC System</Text>
            <Text style={s.navSub}>PRODUCT QUALITY CHECK</Text>
          </View>
        </View>
        <View style={s.onlineBadge}>
          <View style={[s.onlineDot, { backgroundColor: serverOk === null ? '#94A3B8' : serverOk ? '#22C55E' : '#EF4444' }]} />
          <Text style={[s.onlineTxt, { color: serverOk === null ? '#94A3B8' : serverOk ? '#22C55E' : '#EF4444' }]}>
            {DEMO_MODE ? 'DEMO' : serverOk === null ? 'CHECKING' : serverOk ? 'SERVER OK' : 'NO SERVER'}
          </Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={s.content}>
        <View style={s.headWrap}>
          <View style={s.tagPill}><Text style={s.tagTxt}>MANUFACTURING INSPECTION</Text></View>
          <Text style={s.heading}>Product <Text style={{ color: C.orange }}>Quality</Text> Check</Text>
          <Text style={s.sub}>Upload front and back images to verify alignment and detect features.</Text>
        </View>

        {error && (
          <View style={s.errorBanner}><Text style={s.errorTxt}>⚠ {error}</Text></View>
        )}

        {/* INPUT */}
        <Card title="INPUT DATA" accent={C.sky}>
          <SlotLabel>FRONT VIEW</SlotLabel>
          <ImageSlot uri={frontUri} onPick={() => pick('front')} onClear={() => setFrontUri(null)} />
          <View style={{ height: 12 }} />
          <SlotLabel>BACK VIEW</SlotLabel>
          <ImageSlot uri={backUri} onPick={() => pick('back')} onClear={() => setBackUri(null)} />
          <View style={{ height: 16 }} />
          {!results
            ? <TouchableOpacity style={[s.btnOrange, !frontUri && !backUri && { opacity: 0.4 }]} onPress={runCheck} disabled={processing || (!frontUri && !backUri)}>
                {processing ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>RUN CHECK</Text>}
              </TouchableOpacity>
            : <TouchableOpacity style={s.btnOutline} onPress={reset}>
                <Text style={s.btnOutlineTxt}>RESET</Text>
              </TouchableOpacity>
          }
        </Card>

        {/* OUTPUT */}
        <Card title="OUTPUT DATA" accent={C.orange}>
          {processing ? (
            <ScanningAnimation />
          ) : results ? (
            <View>
              {results.front && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={s.dualLabel}>FRONT VIEW RESULT</Text>
                  <View style={s.resultBox}>
                    {results.front.verification_b64
                      ? <ResultImage b64={results.front.verification_b64} />
                      : <Text style={s.placeholder}>No verification image</Text>
                    }
                  </View>
                </View>
              )}
              {results.back && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={s.dualLabel}>BACK VIEW RESULT</Text>
                  <View style={s.resultBox}>
                    {results.back.verification_b64
                      ? <ResultImage b64={results.back.verification_b64} />
                      : <Text style={s.placeholder}>No verification image</Text>
                    }
                  </View>
                </View>
              )}
            </View>
          ) : (
            <EmptyOutput />
          )}
          <View style={[s.legendBox, { marginTop: 8 }]}>
            <Text style={s.legendTitle}>COLOUR LEGEND</Text>
            <LegRow color="#22C55E" label="GREEN" desc="Feature detected / hole present" />
            <LegRow color="#EF4444" label="RED"   desc="Feature missing / hole not found" />
          </View>
        </Card>

        {/* STATS */}
        <Card title="OUTPUT STATISTICS" accent={C.orange}>
          <StatBar label="ALIGNMENT SCORE"  value={primary?.alignment_score ?? null} />
          <StatBar label="MATCH PERCENTAGE" value={primary?.coverage ?? null} />
          <View style={s.analysisHdr}>
            <Text style={s.analysisTtl}>OUTPUT ANALYSIS</Text>
            {!primary && <View style={s.demoTag}><Text style={s.demoTagTxt}>AWAITING</Text></View>}
          </View>
          <View style={s.analysisCard}>
            <DRow label="IDENTIFIED OBJECT" value={primary?.matched_template ?? '—'} color={C.sky} />
            <DRow label="ALIGNMENT"  value={primary ? `${primary.alignment_score}%`  : '—'} color={primary?.high_confidence ? C.green : C.amber} />
            <DRow label="COVERAGE"   value={primary ? `${primary.coverage}%`          : '—'} color={primary?.identified ? C.green : C.amber} />
            <DRow label="CONFIDENCE" value={primary ? (primary.high_confidence ? 'HIGH' : 'LOW') : '—'} color={primary?.high_confidence ? C.green : C.red} />
            <DRow label="STRATEGY"   value={primary?.strategy ?? '—'} color={C.slate} />
            <DRow label="PROC. TIME" value={primary ? `${primary.proc_time_s}s` : '—'} color={C.slate} />
            {primary?.inlier_ratio != null && <DRow label="INLIER RATIO" value={`${primary.inlier_ratio}%`} color={C.slate} />}
            {primary && (
              <View style={s.successRow}>
                <View style={[s.successDot, { backgroundColor: primary.identified ? C.green : C.red }]} />
                <Text style={[s.successTxt, { color: primary.identified ? C.green : C.red }]}>
                  {primary.identified ? 'ALIGNMENT SUCCESSFUL' : 'ALIGNMENT UNCERTAIN'}
                </Text>
              </View>
            )}
          </View>
          {!primary && <Text style={s.demoNote}>Live data will appear after running a check</Text>}
        </Card>

        <View style={s.divider} />
        <Text style={s.featHd}>Feature Extraction</Text>
        <Text style={s.featSub}>Detected features compared against module specification</Text>
        <FeaturePanel title="FRONT VIEW" accent={C.sky}   sideResult={results?.front} />
        <FeaturePanel title="BACK VIEW"  accent={C.green} sideResult={results?.back}  />
      </ScrollView>

      <View style={s.footer}>
        <Text style={s.footerTxt}>PQC SYSTEM - SVCE BENGALURU</Text>
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe:          { flex: 1, backgroundColor: C.navy },
  content:       { padding: 16, paddingBottom: 32 },
  nav:           { backgroundColor: C.navy, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  navLeft:       { flexDirection: 'row', alignItems: 'center', gap: 10 },
  navIcon:       { width: 36, height: 36, borderRadius: 6, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  navIconTxt:    { color: '#fff', fontWeight: '800', fontSize: 11 },
  navTitle:      { color: '#fff', fontWeight: '700', fontSize: 14 },
  navSub:        { color: C.mutedLt, fontSize: 9, letterSpacing: 1 },
  onlineBadge:   { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.navy2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  onlineDot:     { width: 7, height: 7, borderRadius: 999 },
  onlineTxt:     { fontSize: 9, letterSpacing: 1 },
  headWrap:      { alignItems: 'center', marginVertical: 20 },
  tagPill:       { backgroundColor: 'rgba(232,93,4,0.12)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 1, borderColor: 'rgba(232,93,4,0.3)', marginBottom: 8 },
  tagTxt:        { color: C.orange, fontSize: 10, letterSpacing: 1 },
  heading:       { fontSize: 26, fontWeight: '800', color: C.text, textAlign: 'center' },
  sub:           { color: C.muted, fontSize: 13, textAlign: 'center', marginTop: 6, paddingHorizontal: 20 },
  errorBanner:   { backgroundColor: '#FEE2E2', borderRadius: 8, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#FECACA' },
  errorTxt:      { color: C.red, fontSize: 12 },
  card:          { backgroundColor: C.card, borderRadius: 10, borderTopWidth: 3, marginBottom: 16, overflow: 'hidden', elevation: 2 },
  cardHdr:       { backgroundColor: C.navy, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  cardHdrTxt:    { color: '#fff', fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  cardBody:      { padding: 16 },
  slotLbl:       { color: C.sky, fontSize: 10, letterSpacing: 2, marginBottom: 6 },
  // Upload slot
  uploadBox:     { borderWidth: 2, borderColor: C.orange, borderStyle: 'dashed', borderRadius: 10, alignItems: 'center', paddingVertical: 24, backgroundColor: 'rgba(232,93,4,0.04)' },
  uploadIconWrap:{ width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(232,93,4,0.12)', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  uploadPlus:    { fontSize: 28, color: C.orange, lineHeight: 32 },
  uploadTxt:     { color: C.slate, fontSize: 13, fontWeight: '600' },
  uploadSub:     { color: C.mutedLt, fontSize: 10, marginTop: 3 },
  previewBox:    { borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: C.border },
  previewImg:    { width: '100%', height: 140 },
  previewOverlay:{ position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.35)', paddingVertical: 4, paddingHorizontal: 8 },
  previewBadge:  { alignSelf: 'flex-start' },
  previewBadgeTxt:{ color: '#22C55E', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  clearBtn:      { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  clearBtnTxt:   { fontSize: 11, color: C.slate, fontWeight: '700' },
  btnOrange:     { backgroundColor: C.orange, borderRadius: 8, paddingVertical: 13, alignItems: 'center', elevation: 4 },
  btnTxt:        { color: '#fff', fontWeight: '700', fontSize: 14, letterSpacing: 1 },
  btnOutline:    { borderWidth: 2, borderColor: C.border, borderRadius: 8, paddingVertical: 13, alignItems: 'center' },
  btnOutlineTxt: { color: C.slate, fontWeight: '700', fontSize: 14 },
  // Scanning animation
  scanBox:       { height: 220, backgroundColor: C.navy, borderRadius: 10, overflow: 'hidden', marginBottom: 12, justifyContent: 'flex-end' },
  gridLine:      { position: 'absolute', backgroundColor: 'rgba(14,165,233,0.15)' },
  corner:        { position: 'absolute', width: 18, height: 18, borderColor: C.sky },
  scanLine:      { height: 2, backgroundColor: C.orange, shadowColor: C.orange, shadowOpacity: 0.9, shadowRadius: 6, elevation: 4 },
  scanLabelWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, backgroundColor: 'rgba(0,0,0,0.4)' },
  scanLabel:     { color: C.orange, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  // Result image
  resultBox:     { borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: C.divider, backgroundColor: C.card },
  resultImg:     { width: '100%', height: 300 },
  dualLabel:     { color: C.sky, fontSize: 10, letterSpacing: 2, marginBottom: 6 },
  placeholder:   { color: C.mutedLt, fontSize: 11, padding: 20 },
  // Empty output
  emptyOutput:   { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16 },
  emptyCircle:   { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: C.border, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyIcon:     { fontSize: 32, color: C.mutedLt },
  emptyTitle:    { color: C.slate, fontSize: 12, fontWeight: '700', letterSpacing: 2, marginBottom: 6 },
  emptySub:      { color: C.mutedLt, fontSize: 12, textAlign: 'center', lineHeight: 18, marginBottom: 20 },
  stepsRow:      { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step:          { alignItems: 'center', gap: 4 },
  stepNum:       { width: 28, height: 28, borderRadius: 14, backgroundColor: C.navy, color: '#fff', textAlign: 'center', lineHeight: 28, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  stepTxt:       { color: C.muted, fontSize: 10 },
  stepArrow:     { paddingBottom: 14 },
  // Legend
  legendBox:     { backgroundColor: C.inputBg, borderRadius: 8, borderWidth: 1, borderColor: C.divider, padding: 12 },
  legendTitle:   { color: C.muted, fontSize: 9, letterSpacing: 2, marginBottom: 8 },
  // Stats
  analysisHdr:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.divider },
  analysisTtl:   { color: C.muted, fontSize: 10, letterSpacing: 2 },
  demoTag:       { backgroundColor: 'rgba(100,116,139,0.1)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: 'rgba(100,116,139,0.3)' },
  demoTagTxt:    { color: C.muted, fontSize: 9 },
  analysisCard:  { backgroundColor: C.inputBg, borderRadius: 8, borderWidth: 1, borderColor: C.divider, padding: 12 },
  successRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 8 },
  successDot:    { width: 8, height: 8, borderRadius: 999 },
  successTxt:    { fontSize: 10, fontWeight: '700' },
  demoNote:      { color: C.mutedLt, fontSize: 10, textAlign: 'center', marginTop: 6 },
  divider:       { height: 2, backgroundColor: C.orange, opacity: 0.3, borderRadius: 999, marginVertical: 20 },
  featHd:        { fontSize: 22, fontWeight: '800', color: C.text, textAlign: 'center', marginBottom: 4 },
  featSub:       { color: C.muted, fontSize: 12, textAlign: 'center', marginBottom: 16 },
  okBadge:       { backgroundColor: 'rgba(22,163,74,0.1)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: 'rgba(22,163,74,0.3)' },
  okTxt:         { color: C.green, fontSize: 9 },
  waitBadge:     { backgroundColor: 'rgba(100,116,139,0.1)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: 'rgba(100,116,139,0.3)' },
  waitTxt:       { color: C.muted, fontSize: 9 },
  footer:        { backgroundColor: C.navy, paddingVertical: 10, alignItems: 'center' },
  footerTxt:     { color: C.muted, fontSize: 10, letterSpacing: 1 },
})
