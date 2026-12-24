// Ortak arayüz bileşenleri
import React, { useEffect, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Image, Linking, StyleSheet, Animated } from 'react-native';
import { fmtTL, fmtGb, whyText, bottlenecks, fpsEstimate, compareTwo } from '../engine/score.js';

export const C = {
  bg: '#0f1220', card: '#1a1f35', card2: '#222842', text: '#eef0f8', dim: '#9aa3c0', acc: '#f27a1a',
  good: '#33c48d', warn: '#f2b84b', bad: '#ef5b5b', line: '#2c3352', blue: '#7c8cff', gold: '#f5c542',
};

export const openUrl = url => { if (url && /^https:\/\//.test(url)) Linking.openURL(url).catch(() => {}); };

export function Btn({ title, onPress, kind, loading, disabled, small }) {
  const k = kind || 'primary';
  return (
    <TouchableOpacity disabled={disabled || loading} onPress={onPress}
      style={[ui.btn, ui['btn_' + k], small && ui.btnSmall, (disabled || loading) && { opacity: 0.55 }]}>
      {loading ? <ActivityIndicator color="#fff" /> : <Text style={[ui.btnTxt, k === 'ghost' && { color: C.dim }, small && { fontSize: 14 }]}>{title}</Text>}
    </TouchableOpacity>
  );
}
export function Field(props) {
  return <TextInput placeholderTextColor={C.dim} autoCapitalize="none" {...props} style={[ui.input, props.style]} />;
}
export function Chip({ label, active, onPress, locked }) {
  return (
    <TouchableOpacity onPress={onPress} style={[ui.chip, active && ui.chipOn]}>
      <Text style={[ui.chipTxt, active && ui.chipTxtOn]}>{locked ? '🔒 ' : ''}{label}</Text>
    </TouchableOpacity>
  );
}
export function ChipRow({ title, options, value, onChange, multi }) {
  const isOn = v => (multi ? value.includes(v) : value === v);
  const press = v => (!multi ? onChange(v) : onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]));
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={ui.label}>{title}</Text>
      <View style={ui.chipWrap}>
        {multi && <Chip label="Hepsi" active={!value.length} onPress={() => onChange([])} />}
        {options.map(([v, l]) => <Chip key={String(v)} label={l} active={isOn(v)} onPress={() => press(v)} />)}
      </View>
    </View>
  );
}
export function Badge({ text, color }) {
  return <Text style={[ui.badge, { borderColor: color || C.line, color: color || C.dim }]}>{text}</Text>;
}

// Üstten kayan bildirim (ödeme alındı vb.)
export function Toast({ toast, onHide }) {
  const y = useRef(new Animated.Value(-160)).current;
  useEffect(() => {
    if (!toast) return undefined;
    Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
    const t = setTimeout(() => Animated.timing(y, { toValue: -160, duration: 250, useNativeDriver: true }).start(onHide), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  const color = { payment: C.good, success: C.good, warn: C.warn, error: C.bad }[toast.kind] || C.blue;
  return (
    <Animated.View style={[ui.toast, { borderColor: color, transform: [{ translateY: y }] }]}>
      <TouchableOpacity onPress={onHide}>
        <Text style={[ui.toastTitle, { color }]}>{toast.kind === 'payment' ? '💳 ' : '🔔 '}{toast.title}</Text>
        {toast.body ? <Text style={ui.toastBody}>{toast.body}</Text> : null}
      </TouchableOpacity>
    </Animated.View>
  );
}

export function Thumb({ uri }) {
  if (!uri) return <View style={[ui.thumb, ui.thumbEmpty]}><Text style={{ fontSize: 26 }}>💻</Text></View>;
  return <Image source={{ uri }} style={ui.thumb} resizeMode="contain" />;
}

export function SpecLine({ p }) {
  return (
    <Text style={ui.spec}>
      {p.cpu.name} [{p.cpu.score}] · {p.gpu.name} [{Math.round(p.gpu.raw)}]{p.gpu.tgp ? ` ${p.gpu.tgp}W` : ''}{'\n'}
      {p.ram || '?'} GB RAM · {fmtGb(p.ssd)} SSD{p.screen ? ` · ${p.screen}"` : ''}{p.hz ? ` ${p.hz}Hz` : ''} · {p.type === 'laptop' ? 'Laptop' : 'Masaüstü'}
      {p.rating ? ` · ★ ${p.rating.toFixed(1)}${p.reviews ? ` (${p.reviews})` : ''}` : ''}
    </Text>
  );
}
export function WarnList({ items }) {
  if (!items.length) return null;
  return (
    <View style={{ marginTop: 8 }}>
      {items.map((w, i) => (
        <Text key={i} style={[ui.warn, { color: w.level === 'warn' ? C.warn : C.dim }]}>{w.level === 'warn' ? '⚠️ ' : 'ℹ️ '}{w.text}</Text>
      ))}
    </View>
  );
}
export function FpsRow({ p, locked, onUpgrade }) {
  if (locked) {
    return (
      <TouchableOpacity onPress={onUpgrade} style={ui.fpsLocked}>
        <Text style={ui.dimSmall}>🔒 Tahmini oyun FPS'i Premium'da</Text>
      </TouchableOpacity>
    );
  }
  const col = { good: C.good, ok: C.warn, bad: C.bad };
  return (
    <View style={ui.fpsRow}>
      {fpsEstimate(p).map(g => (
        <View key={g.game} style={ui.fpsBox}>
          <Text style={[ui.fpsNum, { color: col[g.level] }]}>~{g.fps}</Text>
          <Text style={ui.fpsGame} numberOfLines={1}>{g.game}</Text>
        </View>
      ))}
    </View>
  );
}
export function TrendLine({ trend }) {
  if (!trend) return null;
  if (trend.firstSeen) return <Text style={ui.dimSmall}>📈 Fiyat takibi bugün başladı</Text>;
  const { diff, days, isLowest } = trend;
  const txt = Math.abs(diff) < 1 ? `Son ${days} günde fiyat değişmedi`
    : diff < 0 ? `Son ${days} günde ${fmtTL(-diff)} düştü` : `Son ${days} günde ${fmtTL(diff)} arttı`;
  return <Text style={[ui.dimSmall, { color: diff < 0 ? C.good : diff > 0 ? C.bad : C.dim }]}>📈 {txt}{isLowest && days > 1 ? ' · en düşük fiyat!' : ''}</Text>;
}

const PICK_META = {
  top: { icon: '🏆', title: 'En Güçlü', color: C.blue },
  value: { icon: '💰', title: 'Fiyat / Performans', color: C.good },
  balanced: { icon: '⚖️', title: 'Dengeli Seçim', color: C.warn },
};
export function ProductCard({ kind, p, top, maxPerf, purpose, premium, fav, onFav, trend, onUpgrade }) {
  const meta = PICK_META[kind];
  return (
    <View style={[ui.pick, { borderColor: meta.color }]}>
      <View style={ui.rowBetween}>
        <Text style={[ui.pickTitle, { color: meta.color }]}>{meta.icon} {meta.title}</Text>
        <View style={ui.row}>
          {onFav && <TouchableOpacity onPress={onFav} style={{ paddingHorizontal: 8 }}><Text style={{ fontSize: 20 }}>{fav ? '❤️' : '🤍'}</Text></TouchableOpacity>}
          <Text style={ui.score}>{Math.round(p.perf / maxPerf * 100)}/100</Text>
        </View>
      </View>
      <TouchableOpacity activeOpacity={0.8} onPress={() => openUrl(p.url)} style={[ui.row, { marginTop: 8 }]}>
        <Thumb uri={p.image} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={ui.name} numberOfLines={3}>{p.title}</Text>
          <Text style={ui.price}>{fmtTL(p.price)} <Text style={ui.src}>· {p.source}</Text></Text>
        </View>
      </TouchableOpacity>
      {premium ? <TrendLine trend={trend} /> : null}
      <Text style={ui.why}>{whyText(kind, p, top)}</Text>
      <SpecLine p={p} />
      <WarnList items={bottlenecks(p, purpose)} />
      {!p.gpu.integrated || purpose === 'oyun' ? <FpsRow p={p} locked={!premium} onUpgrade={onUpgrade} /> : null}
      {p.url ? <TouchableOpacity onPress={() => openUrl(p.url)}><Text style={ui.link}>Ürüne git ›</Text></TouchableOpacity> : null}
    </View>
  );
}

export function ComparePanel({ a, b, title }) {
  const c = compareTwo(a, b);
  return (
    <View style={ui.cmp}>
      <Text style={ui.cmpTitle}>{title}</Text>
      {c.lines.map((l, i) => <Text key={i} style={ui.cmpLine}>• {l}</Text>)}
      <Text style={ui.verdict}>{c.verdict}</Text>
    </View>
  );
}

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  h1: { color: C.text, fontSize: 26, fontWeight: '800', marginBottom: 6 },
  h2: { color: C.text, fontSize: 17, fontWeight: '700', marginBottom: 6 },
  label: { color: C.text, fontSize: 14, fontWeight: '600', marginBottom: 6 },
  dim: { color: C.dim, fontSize: 13, lineHeight: 19, marginBottom: 4 },
  dimSmall: { color: C.dim, fontSize: 12, marginTop: 6 },
  btn: { borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 },
  btnSmall: { padding: 9, marginTop: 8 },
  btn_primary: { backgroundColor: C.acc },
  btn_gold: { backgroundColor: '#b8860b' },
  btn_ghost: { borderWidth: 1, borderColor: C.line },
  btn_danger: { backgroundColor: '#7a2b2b' },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
  input: { backgroundColor: C.card, color: C.text, borderRadius: 10, padding: 12, fontSize: 16, borderWidth: 1, borderColor: C.line, marginBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: C.acc, borderColor: C.acc },
  chipTxt: { color: C.dim, fontSize: 13 },
  chipTxtOn: { color: '#fff', fontWeight: '700' },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  toast: { position: 'absolute', top: 44, left: 12, right: 12, zIndex: 99, elevation: 12, backgroundColor: '#151a2e', borderWidth: 1.5, borderRadius: 14, padding: 14 },
  toastTitle: { fontSize: 16, fontWeight: '800' },
  toastBody: { color: C.text, fontSize: 14, marginTop: 4, lineHeight: 20 },
  thumb: { width: 76, height: 76, borderRadius: 10, backgroundColor: '#fff' },
  thumbEmpty: { backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  spec: { color: C.dim, fontSize: 12, marginTop: 6, lineHeight: 17 },
  warn: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  fpsRow: { flexDirection: 'row', marginTop: 10 },
  fpsBox: { flex: 1, backgroundColor: C.card2, borderRadius: 8, padding: 6, marginRight: 6, alignItems: 'center' },
  fpsNum: { fontSize: 17, fontWeight: '800' },
  fpsGame: { color: C.dim, fontSize: 11 },
  fpsLocked: { marginTop: 8, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', alignItems: 'center' },
  pick: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginTop: 14, borderWidth: 1.5 },
  pickTitle: { fontSize: 16, fontWeight: '800' },
  score: { color: C.text, fontWeight: '800', backgroundColor: C.card2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  name: { color: C.text, fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
  price: { color: C.acc, fontSize: 19, fontWeight: '800', marginTop: 4 },
  src: { color: C.dim, fontSize: 12, fontWeight: '400' },
  why: { color: C.text, fontSize: 13, marginTop: 6, lineHeight: 19 },
  link: { color: C.acc, marginTop: 10, fontWeight: '700' },
  cmp: { backgroundColor: C.card2, borderRadius: 12, padding: 12, marginTop: 14 },
  cmpTitle: { color: C.text, fontWeight: '800', marginBottom: 6 },
  cmpLine: { color: C.dim, fontSize: 13, lineHeight: 19 },
  verdict: { color: C.good, fontSize: 14, fontWeight: '700', marginTop: 8, lineHeight: 20 },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginTop: 12, borderWidth: 1, borderColor: C.line },
  banner: { backgroundColor: '#3a2e12', borderRadius: 10, padding: 10, marginVertical: 8, borderWidth: 1, borderColor: C.warn },
  bannerTxt: { color: C.warn, fontSize: 13, lineHeight: 18 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  err: { color: C.bad, fontSize: 14, marginTop: 8, lineHeight: 20 },
  ok: { color: C.good, fontSize: 14, marginTop: 8, lineHeight: 20 },
});
