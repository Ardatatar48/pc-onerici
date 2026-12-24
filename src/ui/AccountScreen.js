// Hesap: plan / abonelik, bildirimler, favoriler, doğruluk istatistiği, çıkış
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { C, ui, Btn, Badge, Thumb, openUrl } from './components.js';
import { fmtTL } from '../engine/score.js';
import { PLAN, PREMIUM_PRICE_TEXT } from '../config.js';

const fmtDate = s => { try { return new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return s; } };
const fmtTime = s => { try { return new Date(s).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return s; } };

export function AccountScreen({ guest, user, sub, premium, notifications, favorites, stats, onUpgrade, checkoutBusy, onSignOut, onLogin, onRemoveFav, onRefresh }) {
  if (guest) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={ui.h2}>Misafir modundasın</Text>
        <Text style={ui.dim}>Premium, favoriler, fiyat geçmişi ve bildirimler için giriş yapman gerekiyor.</Text>
        <Btn title="Giriş yap / Kayıt ol" onPress={onLogin} />
      </ScrollView>
    );
  }
  const features = [
    ['Kaynaklar', 'Trendyol', 'Trendyol + Hepsiburada'],
    ['Taranan sayfa', `${PLAN.free.pages}`, `${PLAN.premium.pages} (3 kat ilan)`],
    ['Tahmini oyun FPS', '—', '✓'],
    ['Fiyat geçmişi', '—', '✓'],
    ['Favori', `${PLAN.free.favorites}`, 'Sınırsız'],
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      <View style={ui.card}>
        <Text style={ui.label}>{user?.email}</Text>
        <Text style={[ui.dim, { color: C.good }]}>🔐 İki adımlı doğrulama aktif</Text>
      </View>

      <View style={[ui.card, premium && { borderColor: C.gold }]}>
        <View style={ui.rowBetween}>
          <Text style={ui.h2}>{premium ? '⭐ Premium üyesin' : 'Ücretsiz plan'}</Text>
          <Badge text={premium ? 'PREMIUM' : 'ÜCRETSİZ'} color={premium ? C.gold : C.dim} />
        </View>
        {premium && sub?.current_period_end ? (
          <Text style={ui.dim}>{sub.cancel_at_period_end ? 'İptal edildi; ' : 'Yenilenme: '}{fmtDate(sub.current_period_end)}{sub.cancel_at_period_end ? ' tarihine kadar açık' : ''}</Text>
        ) : null}
        {features.map(([k, a, b]) => (
          <View key={k} style={[ui.rowBetween, { paddingVertical: 4 }]}>
            <Text style={[ui.dim, { flex: 1.2, marginBottom: 0 }]}>{k}</Text>
            <Text style={[ui.dim, { flex: 1, marginBottom: 0, textAlign: 'center', color: premium ? C.dim : C.text }]}>{a}</Text>
            <Text style={[ui.dim, { flex: 1.3, marginBottom: 0, textAlign: 'right', color: premium ? C.gold : C.text }]}>{b}</Text>
          </View>
        ))}
        {!premium && (
          <View>
            <Btn title={`Premium'a geç · ${PREMIUM_PRICE_TEXT}`} kind="gold" onPress={onUpgrade} loading={checkoutBusy} />
            <Text style={[ui.dim, { marginTop: 8 }]}>Ödeme Polar'ın güvenli sayfasında yapılır (test ortamı). Test kartı: 4242 4242 4242 4242 · ileri bir tarih · herhangi bir CVC. Ödeme onaylanınca burada bildirim alırsın.</Text>
          </View>
        )}
      </View>

      <View style={ui.card}>
        <View style={ui.rowBetween}>
          <Text style={ui.h2}>🔔 Bildirimler</Text>
          <TouchableOpacity onPress={onRefresh}><Text style={{ color: C.acc }}>Yenile</Text></TouchableOpacity>
        </View>
        {!notifications.length && <Text style={ui.dim}>Henüz bildirim yok.</Text>}
        {notifications.map(n => (
          <View key={n.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text style={[ui.label, { marginBottom: 2, color: n.kind === 'payment' ? C.good : n.kind === 'warn' ? C.warn : C.text }]}>{n.read ? '' : '● '}{n.title}</Text>
            {n.body ? <Text style={ui.dim}>{n.body}</Text> : null}
            <Text style={[ui.dim, { fontSize: 11 }]}>{fmtTime(n.created_at)}</Text>
          </View>
        ))}
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>❤️ Favoriler ({favorites.length}{premium ? '' : `/${PLAN.free.favorites}`})</Text>
        {!favorites.length && <Text style={ui.dim}>Sonuç ekranında 🤍'ye dokunarak ekleyebilirsin.</Text>}
        {favorites.map(fv => (
          <View key={fv.product_key} style={[ui.row, { paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }]}>
            <TouchableOpacity style={[ui.row, { flex: 1 }]} onPress={() => openUrl(fv.item.url)}>
              <Thumb uri={fv.item.image} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={ui.name} numberOfLines={2}>{fv.item.title}</Text>
                <Text style={{ color: C.acc, fontWeight: '700' }}>{fmtTL(fv.item.price)} · {fv.item.source}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onRemoveFav(fv.product_key)} style={{ padding: 8 }}><Text style={{ color: C.bad }}>Sil</Text></TouchableOpacity>
          </View>
        ))}
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>🧪 Ayrıştırma doğruluğu</Text>
        {stats && stats.n ? (
          <Text style={ui.dim}>Kontrol ettiğin {stats.n} gerçek ilanın {stats.ok} tanesi doğru okundu: <Text style={{ color: C.good, fontWeight: '800' }}>%{Math.round(100 * stats.ok / stats.n)}</Text></Text>
        ) : <Text style={ui.dim}>Sonuç listesinde "Doğruluk kontrolü"nü açıp ilanları ✓/✗ ile işaretle; gerçek ilanlardaki doğruluk oranı burada çıkar.</Text>}
      </View>

      <Btn title="Çıkış yap" kind="ghost" onPress={onSignOut} />
    </ScrollView>
  );
}
