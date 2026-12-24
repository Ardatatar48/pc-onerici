// Giriş, kayıt ve iki adımlı doğrulama (2FA) ekranları
import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { C, ui, Btn, Field } from './components.js';
import { signIn, signUp, signOut, enrollTotp, verifyTotp, verifyLogin } from '../services/backend-core.js';

export function AuthScreen({ onGuest }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function submit() {
    setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg({ err: 'Geçerli bir e-posta gir.' });
    if (pw.length < 6) return setMsg({ err: 'Şifre en az 6 karakter olmalı.' });
    setBusy(true);
    try {
      if (mode === 'login') await signIn(email, pw);
      else {
        const r = await signUp(email, pw);
        if (r.needsConfirm) setMsg({ ok: 'Kayıt tamam! E-postana gelen doğrulama bağlantısına tıkla, sonra giriş yap.' });
      }
    } catch (e) { setMsg({ err: e.message }); }
    setBusy(false);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 30 }} keyboardShouldPersistTaps="handled">
      <Text style={[ui.h1, { fontSize: 30 }]}>💻 PC Önerici</Text>
      <Text style={ui.dim}>Trendyol ve Hepsiburada'daki bilgisayarları puanlar, bütçene göre en mantıklı 3 tanesini önerir.</Text>
      <View style={[ui.row, { marginTop: 22, marginBottom: 14 }]}>
        {[['login', 'Giriş yap'], ['signup', 'Kayıt ol']].map(([k, l]) => (
          <TouchableOpacity key={k} onPress={() => { setMode(k); setMsg(null); }} style={{ marginRight: 18 }}>
            <Text style={[ui.h2, { color: mode === k ? C.acc : C.dim }]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Field placeholder="E-posta" keyboardType="email-address" value={email} onChangeText={setEmail} autoComplete="email" />
      <Field placeholder="Şifre (en az 6 karakter)" secureTextEntry value={pw} onChangeText={setPw} />
      <Btn title={mode === 'login' ? 'Giriş yap' : 'Hesap oluştur'} onPress={submit} loading={busy} />
      {msg && msg.err ? <Text style={ui.err}>{msg.err}</Text> : null}
      {msg && msg.ok ? <Text style={ui.ok}>{msg.ok}</Text> : null}
      <Text style={[ui.dim, { marginTop: 16 }]}>🔐 Hesabın iki adımlı doğrulama (Google/Microsoft Authenticator) ile korunur.</Text>
      <Btn title="Giriş yapmadan dene (ücretsiz plan)" kind="ghost" onPress={onGuest} />
    </ScrollView>
  );
}

// 2FA kurulumu: QR yerine aynı telefonda "Authenticator'da aç" bağlantısı + elle girilecek anahtar
export function MfaEnrollScreen({ onDone }) {
  const [enr, setEnr] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function start() {
    setErr(null);
    try { setEnr(await enrollTotp()); } catch (e) { setErr(e.message); }
  }
  useEffect(() => { start(); }, []);

  async function verify() {
    setBusy(true); setErr(null);
    try { await verifyTotp(enr.factorId, code); onDone(); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const grouped = enr ? enr.secret.replace(/(.{4})/g, '$1 ').trim() : '';

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 30 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>🔐 İki adımlı doğrulama</Text>
      <Text style={ui.dim}>Hesabını korumak ve ödeme yapabilmek için 2FA kurulumu gerekli. Google Authenticator ya da Microsoft Authenticator kullanabilirsin.</Text>
      {!enr && !err ? <Text style={[ui.dim, { marginTop: 20 }]}>Hazırlanıyor…</Text> : null}
      {enr ? (
        <View>
          <View style={ui.card}>
            <Text style={ui.label}>1) Doğrulayıcı uygulamaya ekle</Text>
            <Btn title="Authenticator uygulamasında aç" onPress={() => Linking.openURL(enr.uri).catch(() => setErr('Doğrulayıcı uygulama bulunamadı. Anahtarı elle gir.'))} small />
            <Text style={[ui.dim, { marginTop: 10 }]}>Açılmazsa uygulamada "Kurulum anahtarı gir" seçeneğine bu anahtarı yaz (basılı tutup kopyalayabilirsin):</Text>
            <Text selectable style={{ color: C.gold, fontSize: 17, fontWeight: '800', letterSpacing: 1, marginTop: 6 }}>{grouped}</Text>
          </View>
          <View style={ui.card}>
            <Text style={ui.label}>2) Uygulamadaki 6 haneli kodu gir</Text>
            <Field placeholder="123456" keyboardType="number-pad" maxLength={6} value={code} onChangeText={v => setCode(v.replace(/\D/g, ''))} style={{ fontSize: 24, letterSpacing: 6, textAlign: 'center' }} />
            <Btn title="Doğrula ve etkinleştir" onPress={verify} loading={busy} disabled={code.length !== 6} />
          </View>
        </View>
      ) : null}
      {err ? <Text style={ui.err}>{err}</Text> : null}
      {err && !enr ? <Btn title="Tekrar dene" kind="ghost" onPress={start} /> : null}
      <Btn title="Çıkış yap" kind="ghost" onPress={signOut} small />
    </ScrollView>
  );
}

// Girişte ikinci adım: authenticator kodu
export function MfaVerifyScreen({ onDone }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  async function verify() {
    setBusy(true); setErr(null);
    try { await verifyLogin(code); onDone(); } catch (e) { setErr(e.message); setCode(''); }
    setBusy(false);
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>🔐 Doğrulama kodu</Text>
      <Text style={ui.dim}>Authenticator uygulamandaki 6 haneli "PC Önerici" kodunu gir.</Text>
      <Field placeholder="123456" keyboardType="number-pad" maxLength={6} value={code} onChangeText={v => setCode(v.replace(/\D/g, ''))}
        style={{ fontSize: 26, letterSpacing: 8, textAlign: 'center', marginTop: 16 }} autoFocus />
      <Btn title="Giriş yap" onPress={verify} loading={busy} disabled={code.length !== 6} />
      {err ? <Text style={ui.err}>{err}</Text> : null}
      <Btn title="Farklı hesapla giriş yap" kind="ghost" onPress={signOut} small />
    </ScrollView>
  );
}
