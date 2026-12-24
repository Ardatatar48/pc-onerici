// Arama ekranı: doğal dille arama + filtreler
import React, { useState } from 'react';
import { View, Text, ScrollView, Switch, TouchableOpacity } from 'react-native';
import { C, ui, Btn, Field, Chip, ChipRow, Badge } from './components.js';
import { PURPOSES } from '../engine/score.js';
import { parseQuery } from '../engine/nlsearch.js';

const BRAND_OPTS = ['Lenovo', 'Asus', 'MSI', 'HP', 'Dell', 'Acer', 'Apple', 'Monster', 'Casper', 'Huawei'];

export const DEFAULT_FILTERS = {
  min: '', max: '', type: 'hepsi', purpose: 'genel', minRam: 0, minSsd: 0, brands: [], screen: 'hepsi',
  noRefurb: true, hepsiburada: true, minGpu: null,
};

export function SearchScreen({ f, setF, onSearch, premium, onUpgrade }) {
  const [q, setQ] = useState('');
  const [chips, setChips] = useState([]);
  const set = patch => setF({ ...f, ...patch });

  function understand() {
    const { filters, chips: c } = parseQuery(q);
    const next = { ...DEFAULT_FILTERS, hepsiburada: f.hepsiburada };
    if (filters.min) next.min = String(filters.min);
    if (filters.max) next.max = String(filters.max);
    for (const k of ['type', 'purpose', 'minRam', 'minSsd', 'brands', 'screen', 'minGpu']) if (filters[k] != null) next[k] = filters[k];
    if (filters.noRefurb === false) next.noRefurb = false;
    setF(next);
    setChips(c.length ? c : ['Anlayamadım, filtreleri elle seçebilirsin']);
    return next;
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.dim}>Ne aradığını yaz ya da aşağıdan filtre seç. Örnek: "50 bine oyun laptopu, en az 16 GB RAM"</Text>
      <Field placeholder="ör. yazılım için 40-60 bin arası lenovo laptop" value={q} onChangeText={setQ}
        onSubmitEditing={() => q.trim() && onSearch(understand())} returnKeyType="search" />
      <View style={ui.row}>
        <View style={{ flex: 1, marginRight: 8 }}><Btn title="Anla ve öner" onPress={() => q.trim() && onSearch(understand())} disabled={!q.trim()} small /></View>
        <View style={{ flex: 1 }}><Btn title="Sadece filtrele" kind="ghost" onPress={understand} disabled={!q.trim()} small /></View>
      </View>
      {chips.length ? (
        <View style={[ui.chipWrap, { marginTop: 10 }]}>
          <Text style={[ui.dim, { marginRight: 6 }]}>Anladığım:</Text>
          {chips.map((c, i) => <View key={i} style={{ marginRight: 6, marginBottom: 6 }}><Badge text={c} color={C.acc} /></View>)}
        </View>
      ) : null}

      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 16 }} />
      <Text style={ui.label}>Bütçe (TL)</Text>
      <View style={ui.row}>
        <Field style={{ flex: 1, marginRight: 8 }} placeholder="En az" keyboardType="numeric" value={f.min} onChangeText={v => set({ min: v.replace(/\D/g, '') })} />
        <Field style={{ flex: 1 }} placeholder="En çok" keyboardType="numeric" value={f.max} onChangeText={v => set({ max: v.replace(/\D/g, '') })} />
      </View>
      <ChipRow title="Tür" value={f.type} onChange={v => set({ type: v })} options={[['hepsi', 'Hepsi'], ['laptop', 'Laptop'], ['desktop', 'Masaüstü']]} />
      <ChipRow title="Kullanım amacı" value={f.purpose} onChange={v => set({ purpose: v })} options={Object.entries(PURPOSES).map(([k, v]) => [k, v.label])} />
      <ChipRow title="En az RAM" value={f.minRam} onChange={v => set({ minRam: v })} options={[[0, 'Hepsi'], [8, '8 GB+'], [16, '16 GB+'], [32, '32 GB+']]} />
      <ChipRow title="En az SSD" value={f.minSsd} onChange={v => set({ minSsd: v })} options={[[0, 'Hepsi'], [256, '256 GB+'], [500, '512 GB+'], [1000, '1 TB+']]} />
      {f.type !== 'desktop' && (
        <ChipRow title="Ekran (laptop)" value={f.screen} onChange={v => set({ screen: v })} options={[['hepsi', 'Hepsi'], ['kucuk', '13–14"'], ['orta', '15–16"'], ['buyuk', '17"+']]} />
      )}
      <ChipRow title="Marka" value={f.brands} onChange={v => set({ brands: v })} multi options={BRAND_OPTS.map(b => [b, b])} />
      {f.minGpu ? (
        <View style={[ui.rowBetween, { marginBottom: 12 }]}>
          <Text style={ui.label}>En az ekran kartı: {f.minGpu.name}</Text>
          <TouchableOpacity onPress={() => set({ minGpu: null })}><Text style={{ color: C.acc }}>Kaldır</Text></TouchableOpacity>
        </View>
      ) : null}

      <View style={ui.switchRow}>
        <Text style={ui.label}>Yenilenmiş/teşhir ürünleri gizle</Text>
        <Switch value={f.noRefurb} onValueChange={v => set({ noRefurb: v })} />
      </View>
      <View style={ui.switchRow}>
        <Text style={ui.label}>Trendyol</Text>
        <Switch value disabled />
      </View>
      <View style={ui.switchRow}>
        <Text style={ui.label}>{premium ? '' : '🔒 '}Hepsiburada {premium ? '' : '(Premium)'}</Text>
        {premium ? <Switch value={f.hepsiburada} onValueChange={v => set({ hepsiburada: v })} />
          : <Chip label="Aç" locked onPress={onUpgrade} />}
      </View>

      <Btn title="Bilgisayar Öner" onPress={() => onSearch(f)} />
      <Btn title="Örnek veriyle dene (internetsiz demo)" kind="ghost" onPress={() => onSearch(f, true)} small />
      <Text style={[ui.dim, { marginTop: 16 }]}>
        Puanlama: işlemci (seri, nesil, H/HX/U eki), ekran kartı (benchmark tablosu, laptopta watt/TGP), RAM ve SSD, kullanım amacına göre ağırlıklandırılır.
        🏆 en yüksek puan · 💰 en iyi puan/fiyat (en güçlünün en az %70'i) · ⚖️ ikisinin dengesi.
      </Text>
    </ScrollView>
  );
}
