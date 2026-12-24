// PC Önerici v2 — giriş + 2FA, Polar aboneliği, canlı ilan analizi
import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StatusBar, Platform, AppState, Linking } from 'react-native';
import { C, ui, Toast, Badge } from './src/ui/components.js';
import { AuthScreen, MfaEnrollScreen, MfaVerifyScreen } from './src/ui/AuthScreens.js';
import { SearchScreen, DEFAULT_FILTERS } from './src/ui/SearchScreen.js';
import { ResultsScreen } from './src/ui/ResultsScreen.js';
import { AccountScreen } from './src/ui/AccountScreen.js';
import { runSearch } from './src/services/search.js';
import { PLAN } from './src/config.js';
import { backendConfigured } from './src/services/backend.js';
import {
  onAuthChange, getAuthState, signOut, getSubscription, isPremium, startCheckout, subscribeUser,
  listNotifications, markAllRead, listFavorites, addFavorite, removeFavorite, recordPrices, getPriceHistory,
  sendFeedback, feedbackStats,
} from './src/services/backend-core.js';

const TOP_PAD = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 6 : 54;

export default function App() {
  const [stage, setStage] = useState(backendConfigured ? 'loading' : 'guest');
  const [user, setUser] = useState(null);
  const [sub, setSub] = useState(null);
  const [notifs, setNotifs] = useState([]);
  const [favs, setFavs] = useState([]);
  const [stats, setStats] = useState(null);
  const [toast, setToast] = useState(null);
  const [tab, setTab] = useState('search');
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState({});
  const [history, setHistory] = useState(null);
  const [feedbackDone, setFeedbackDone] = useState({});
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const premium = stage === 'ready' && isPremium(sub);
  const plan = premium ? PLAN.premium : PLAN.free;
  const signedIn = stage === 'ready';
  const unread = notifs.filter(n => !n.read).length;

  // ---- Oturum durumu ----
  async function refreshAuth() {
    try {
      const s = await getAuthState();
      setUser(s.user);
      setStage(prev => (prev === 'guest' && s.stage === 'signedOut' ? 'guest' : s.stage));
    } catch (e) { setStage('signedOut'); }
  }
  useEffect(() => {
    if (!backendConfigured) return undefined;
    refreshAuth();
    return onAuthChange(refreshAuth);
  }, []);

  // ---- Kullanıcı verileri + Realtime (ödeme bildirimi anında gelir) ----
  async function loadUserData() {
    if (!user) return;
    const [s, n, f, st] = await Promise.all([
      getSubscription(user.id).catch(() => null), listNotifications().catch(() => []),
      listFavorites().catch(() => []), feedbackStats().catch(() => null),
    ]);
    setSub(s); setNotifs(n); setFavs(f); setStats(st);
  }
  useEffect(() => {
    if (stage !== 'ready' || !user) return undefined;
    loadUserData();
    const off = subscribeUser(user.id, {
      onSubscription: row => row && setSub(row),
      onNotification: row => { if (!row) return; setNotifs(prev => [row, ...prev.filter(x => x.id !== row.id)]); setToast(row); },
    });
    // Ödeme sayfasından uygulamaya dönünce durumu tazele
    const app = AppState.addEventListener('change', s => { if (s === 'active') loadUserData(); });
    return () => { off(); app.remove(); };
  }, [stage, user && user.id]);

  // ---- Arama ----
  async function doSearch(f, useDemo) {
    setBusy(true); setLive({}); setHistory(null); setFeedbackDone({});
    const r = await runSearch(f, { plan, useDemo, onStatus: setLive });
    setRes(r); setTab('results'); setBusy(false);
    if (signedIn && !r.demo) {
      recordPrices(r.list).catch(() => {});
      if (premium) getPriceHistory(r.list.slice(0, 40).map(p => p.key)).then(setHistory).catch(() => {});
    }
  }

  // ---- Premium (Polar checkout) ----
  function goLogin() {
    if (!backendConfigured) { setToast({ kind: 'warn', title: 'Sunucu ayarlanmadı', body: 'Giriş ve Premium için src/config.js içine Supabase adresini ve anahtarını yaz.' }); return; }
    setStage('signedOut');
  }
  async function upgrade() {
    if (!signedIn) { goLogin(); return; }
    setCheckoutBusy(true);
    try {
      const url = await startCheckout();
      setToast({ kind: 'info', title: 'Ödeme sayfası açılıyor', body: 'Test kartı: 4242 4242 4242 4242 · ileri tarih · herhangi CVC. Ödeme onaylanınca burada bildirim alacaksın.' });
      await Linking.openURL(url);
    } catch (e) { setToast({ kind: 'error', title: 'Ödeme başlatılamadı', body: e.message }); }
    setCheckoutBusy(false);
  }

  async function toggleFav(p) {
    const has = favs.some(f => f.product_key === p.key);
    try {
      if (has) { await removeFavorite(p.key); setFavs(favs.filter(f => f.product_key !== p.key)); return; }
      if (favs.length >= plan.favorites) { setToast({ kind: 'warn', title: 'Favori sınırı', body: `Ücretsiz planda en fazla ${plan.favorites} favori. Premium'da sınırsız.` }); return; }
      await addFavorite(p);
      setFavs([{ product_key: p.key, item: p, created_at: new Date().toISOString() }, ...favs]);
    } catch (e) { setToast({ kind: 'error', title: 'Favori kaydedilemedi', body: e.message }); }
  }
  async function feedback(p, ok) {
    setFeedbackDone(d => ({ ...d, [p.key]: ok }));
    try { await sendFeedback(p, ok); setStats(await feedbackStats()); } catch (e) { setToast({ kind: 'error', title: 'Kaydedilemedi', body: e.message }); }
  }
  async function openAccount() {
    setTab('account');
    if (unread && user) { await markAllRead(user.id).catch(() => {}); setTimeout(() => setNotifs(n => n.map(x => ({ ...x, read: true }))), 1500); }
  }

  // ---- Ekranlar ----
  const shell = children => (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: TOP_PAD }}>
      <StatusBar barStyle="light-content" />
      {children}
      <Toast toast={toast} onHide={() => setToast(null)} />
    </View>
  );
  if (stage === 'loading') return shell(<ActivityIndicator style={{ marginTop: 80 }} size="large" color={C.acc} />);
  if (stage === 'signedOut') return shell(<AuthScreen onGuest={() => setStage('guest')} />);
  if (stage === 'needsEnroll') return shell(<MfaEnrollScreen onDone={refreshAuth} />);
  if (stage === 'needsVerify') return shell(<MfaVerifyScreen onDone={refreshAuth} />);

  if (busy) {
    return shell(
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <ActivityIndicator size="large" color={C.acc} />
        <Text style={[ui.h2, { marginTop: 16 }]}>Siteler taranıyor…</Text>
        {Object.values(live).map(s => <Text key={s.label} style={ui.dim}>{s.label}: {s.done}/{s.total} sayfa · {s.count} ilan</Text>)}
      </View>
    );
  }

  const TabBtn = ({ k, label, onPress }) => (
    <TouchableOpacity onPress={onPress || (() => setTab(k))} style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}>
      <Text style={{ color: tab === k ? C.acc : C.dim, fontWeight: tab === k ? '800' : '500' }}>{label}</Text>
    </TouchableOpacity>
  );
  return shell(
    <View style={{ flex: 1 }}>
      <View style={[ui.rowBetween, { paddingHorizontal: 16, paddingBottom: 8 }]}>
        <Text style={[ui.h1, { marginBottom: 0, fontSize: 22 }]}>💻 PC Önerici</Text>
        <View style={ui.row}>
          <Badge text={premium ? '⭐ PREMIUM' : stage === 'guest' ? 'MİSAFİR' : 'ÜCRETSİZ'} color={premium ? C.gold : C.dim} />
          {signedIn && (
            <TouchableOpacity onPress={openAccount} style={{ marginLeft: 12 }}>
              <Text style={{ fontSize: 20 }}>🔔{unread ? <Text style={{ color: C.bad, fontSize: 13, fontWeight: '800' }}> {unread}</Text> : null}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      {!backendConfigured && <Text style={[ui.dim, { paddingHorizontal: 16, color: C.warn }]}>Sunucu ayarlanmadı (src/config.js). Uygulama misafir modunda çalışıyor.</Text>}
      <View style={{ flex: 1 }}>
        {tab === 'search' && <SearchScreen f={filters} setF={setFilters} onSearch={doSearch} premium={premium} onUpgrade={upgrade} />}
        {tab === 'results' && res && (
          <ResultsScreen res={res} premium={premium} signedIn={signedIn} favKeys={favs.map(f => f.product_key)} onToggleFav={toggleFav}
            onUpgrade={upgrade} history={history} onFeedback={feedback} feedbackDone={feedbackDone} />
        )}
        {tab === 'account' && (
          <AccountScreen guest={!signedIn} user={user} sub={sub} premium={premium} notifications={notifs} favorites={favs} stats={stats}
            onUpgrade={upgrade} checkoutBusy={checkoutBusy} onSignOut={async () => { await signOut(); setTab('search'); }}
            onLogin={goLogin} onRemoveFav={k => toggleFav({ key: k })} onRefresh={loadUserData} />
        )}
      </View>
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card, paddingBottom: Platform.OS === 'ios' ? 18 : 0 }}>
        <TabBtn k="search" label="🔍 Ara" />
        <TabBtn k="results" label="📋 Sonuçlar" onPress={() => res && setTab('results')} />
        <TabBtn k="account" label={`👤 Hesap${unread ? ` (${unread})` : ''}`} onPress={openAccount} />
      </View>
    </View>
  );
}
