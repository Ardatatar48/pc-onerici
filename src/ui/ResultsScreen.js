// Sonuç ekranı: 3 öneri, karşılaştırma, sıralanabilir liste, favori, doğruluk kontrolü
import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { C, ui, Chip, ProductCard, ComparePanel, SpecLine, Thumb, TrendLine, WarnList, openUrl } from './components.js';
import { SORTS, fmtTL, bottlenecks } from '../engine/score.js';
import { priceTrend } from '../services/backend-core.js';

export function ResultsScreen({ res, premium, signedIn, favKeys, onToggleFav, onUpgrade, history, onFeedback, feedbackDone }) {
  const [sort, setSort] = useState('puan');
  const [sel, setSel] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [checkMode, setCheckMode] = useState(false);
  const { rec, list, purpose } = res;
  const maxPerf = list.length ? Math.max(...list.map(p => p.perf)) : 1;
  const sorted = [...list].sort(SORTS[sort].fn);
  const trendOf = p => (premium && history ? priceTrend(history[p.key], p.price) : null);
  const toggleSel = p => setSel(s => (s.includes(p) ? s.filter(x => x !== p) : [...s.slice(-1), p]));
  const fav = p => (signedIn ? { fav: favKeys.includes(p.key), onFav: () => onToggleFav(p) } : {});

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      {Object.values(res.status).map(s => (
        <Text key={s.label} style={ui.dim}>
          {s.label}: {s.count ? `${s.count} ilan çekildi ✓` : `alınamadı ✗ (${[...new Set(s.errors)].slice(0, 2).join(', ') || 'bilinmiyor'})`}
        </Text>
      ))}
      {res.demo && (
        <View style={ui.banner}>
          <Text style={ui.bannerTxt}>{res.manualDemo ? 'Demo modu: ' : 'Canlı veri alınamadı. '}ÖRNEK veri gösteriliyor. Bunlar gerçek ilan değil, fiyatlar temsili.</Text>
        </View>
      )}
      <Text style={ui.dim}>{list.length} bilgisayar filtrelerine uydu (toplam {res.parsed} geçerli ilan).</Text>
      {!premium && <TouchableOpacity onPress={onUpgrade}><Text style={[ui.dim, { color: C.gold }]}>⭐ Premium: Hepsiburada + 3 kat ilan + tahmini FPS + fiyat geçmişi</Text></TouchableOpacity>}

      {!list.length && <Text style={[ui.h2, { marginTop: 20 }]}>Bu filtrelere uyan bilgisayar yok. Bütçeyi genişletip tekrar dene.</Text>}
      {['top', 'value', 'balanced'].map(k => rec[k] && (
        <ProductCard key={k} kind={k} p={rec[k]} top={rec.top} maxPerf={maxPerf} purpose={purpose} premium={premium}
          trend={trendOf(rec[k])} onUpgrade={onUpgrade} {...fav(rec[k])} />
      ))}
      {rec.top && rec.value && <ComparePanel a={rec.top} b={rec.value} title="🏆 En güçlü vs 💰 Fiyat/performans" />}

      {list.length > 0 && (
        <View style={{ marginTop: 20 }}>
          <TouchableOpacity onPress={() => setShowAll(!showAll)}>
            <Text style={ui.h2}>{showAll ? '▾' : '▸'} Tüm uygun bilgisayarlar ({list.length})</Text>
          </TouchableOpacity>
          {showAll && (
            <View>
              <View style={ui.chipWrap}>
                {Object.entries(SORTS).map(([k, s]) => <Chip key={k} label={s.label} active={sort === k} onPress={() => setSort(k)} />)}
              </View>
              <View style={ui.rowBetween}>
                <Text style={ui.dim}>⇄ ile iki ürün seçip karşılaştır.</Text>
                {signedIn && !res.demo ? (
                  <TouchableOpacity onPress={() => setCheckMode(!checkMode)}>
                    <Text style={{ color: checkMode ? C.acc : C.dim, fontSize: 13 }}>{checkMode ? '✓ Kontrol modu' : '🧪 Doğruluk kontrolü'}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {checkMode && <Text style={[ui.dim, { color: C.warn }]}>Her ilanın başlığı ile okunan özellikleri karşılaştır: doğruysa ✓, yanlışsa ✗. Sonuç Hesap ekranında doğruluk yüzdesi olarak görünür.</Text>}
            </View>
          )}
          {sel.length === 2 && <ComparePanel a={sel[0]} b={sel[1]} title="Seçtiğin iki bilgisayar" />}
          {showAll && sorted.slice(0, 80).map(p => {
            const on = sel.includes(p);
            const done = feedbackDone[p.key];
            const f = fav(p);
            return (
              <View key={p.key + p.source} style={[ui.card, { padding: 12, marginTop: 10 }, on && { borderColor: C.acc }]}>
                <View style={ui.row}>
                  <TouchableOpacity style={[ui.row, { flex: 1 }]} onPress={() => openUrl(p.url)}>
                    <Thumb uri={p.image} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={ui.name} numberOfLines={2}>{p.title}</Text>
                      <Text style={{ color: C.acc, fontWeight: '700', marginTop: 4 }}>{fmtTL(p.price)} · puan {Math.round(p.perf / maxPerf * 100)} · {p.source}</Text>
                    </View>
                  </TouchableOpacity>
                  <View style={{ marginLeft: 8, alignItems: 'center' }}>
                    {f.onFav && <TouchableOpacity onPress={f.onFav}><Text style={{ fontSize: 20 }}>{f.fav ? '❤️' : '🤍'}</Text></TouchableOpacity>}
                    <TouchableOpacity onPress={() => toggleSel(p)} style={{ marginTop: 8, width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: on ? C.acc : C.line, backgroundColor: on ? C.acc : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: C.text }}>{on ? '✓' : '⇄'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <SpecLine p={p} />
                <TrendLine trend={trendOf(p)} />
                <WarnList items={bottlenecks(p, purpose).filter(w => w.level === 'warn')} />
                {checkMode && (
                  done != null ? <Text style={[ui.dimSmall, { color: done ? C.good : C.bad }]}>{done ? '✓ Doğru olarak işaretlendi' : '✗ Hatalı olarak işaretlendi'}</Text> : (
                    <View style={[ui.row, { marginTop: 8 }]}>
                      <Text style={[ui.dim, { flex: 1, marginBottom: 0 }]}>Özellikler doğru mu?</Text>
                      <TouchableOpacity onPress={() => onFeedback(p, true)} style={{ paddingHorizontal: 14, paddingVertical: 6 }}><Text style={{ color: C.good, fontSize: 18 }}>✓</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => onFeedback(p, false)} style={{ paddingHorizontal: 14, paddingVertical: 6 }}><Text style={{ color: C.bad, fontSize: 18 }}>✗</Text></TouchableOpacity>
                    </View>
                  )
                )}
              </View>
            );
          })}
        </View>
      )}
      <Text style={[ui.dim, { marginTop: 20 }]}>Puanlar ve FPS değerleri yaklaşıktır (±%25). İşlemci/ekran kartı değerleri uygulamadaki benchmark tablosundan gelir.</Text>
    </ScrollView>
  );
}
