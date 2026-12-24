<div align="center">

# 💻 PC Önerici

**Bütçeni yaz, sana en uygun bilgisayarı bulsun.**

Trendyol ve Hepsiburada ilanlarını okur, donanımı ilan başlığından çıkarır, puanlar ve üç net öneri sunar.

AII452 dersi (Amr Hoca) için hazırlanmıştır.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-React%20Native-000020?logo=expo&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-mobil%20backend-3FCF8E?logo=supabase&logoColor=white)

[Hızlı başlangıç](#-hızlı-başlangıç) · [Özellikler](#-özellikler) · [Nasıl çalışır](#-nasıl-çalışır) · [Mobil kurulum](#-mobil-sürüm) · [English](README.en.md)

</div>

![Öneri sonuçları](docs/sonuclar.png)

<sub>Ekran görüntüleri testlerde kullanılan örnek ilanlarla alındı; fiyatlar gerçek değildir.</sub>

## 🎯 Ne yapar?

"60 bine oyun laptopu" yazman yeterli. Uygulama uygun ilanlardan üçünü seçer:

| | Öneri | Nasıl seçilir |
|---|---|---|
| 🏆 | **En Güçlü** | Bütçedeki en yüksek performans |
| 💰 | **Fiyat / Performans** | En güçlünün en az %70'i kadar performans veren en iyi puan/fiyat oranı |
| ⚖️ | **Dengeli Seçim** | Performans ile fiyatın ortası |

Yanında sade bir karşılaştırma da verir: *"En güçlüden sadece ~%19 yavaş ama 16.000 TL daha ucuz."*

## 🚀 Hızlı başlangıç

PC sürümü için `npm install`, Expo ya da Supabase gerekmez; yalnızca **Node.js 18+** yeterlidir.

- **Windows:** `BASLAT.bat` dosyasına çift tıkla. Node.js yoksa `winget` ile kurmayı dener.
- **macOS / Linux:** `sh baslat.command`
- **Terminalden:** `node server.js`

Uygulama `http://localhost:5173` adresinde açılır. Hesap açmadan misafir olarak deneyebilirsin.

> [!NOTE]
> Node.js, OneDrive ile eşitlenen klasörlerde `EPERM` hatası verebilir. `BASLAT.bat` bu yüzden uygulamayı `%LOCALAPPDATA%\PC-Onerici` klasörüne kopyalayıp oradan çalıştırır.

## ✨ Özellikler

| | Ücretsiz | Premium |
|---|:---:|:---:|
| Mağazalar | Trendyol | Trendyol + Hepsiburada |
| Sorgu başına sayfa | 1 | 3 |
| Üç öneri ve karşılaştırma | ✓ | ✓ |
| Türkçe doğal dille arama | ✓ | ✓ |
| Darboğaz uyarıları | ✓ | ✓ |
| Tahmini FPS (CS2, GTA V, Cyberpunk 2077) | – | ✓ |
| 30 günlük fiyat geçmişi | – | ✓ |
| Favoriler | 3 | Sınırsız |

- **Darboğaz uyarıları:** oyun için 8 GB RAM, güçlü ekran kartına zayıf işlemci, 60 Hz ekran, düşük TGP ve yenilenmiş ürünler.
- **Doğruluk kontrolü:** okunan ilanları doğru/yanlış diye işaretleyip gerçek başarı oranını görebilirsin.
- **Çevrimdışı demo:** mağazalara ulaşılamazsa açıkça etiketlenmiş örnek veriyle çalışır.

Premium ödemesi **Polar sandbox** üzerinden yapılır; gerçek para çekilmez.

![Arama ekranı](docs/arama.png)

## 🧠 Nasıl çalışır

```mermaid
flowchart LR
  A["Türkçe arama<br/>60 bine oyun laptopu"] --> B[Filtreler]
  B --> C["İlanlar<br/>Trendyol · Hepsiburada"]
  C --> D["Başlıktan donanım okuma<br/>CPU · GPU · RAM · SSD"]
  D --> E["Amaca göre puanlama"]
  E --> F["🏆 💰 ⚖️ Üç öneri"]
```

1. **Okuma:** Intel Core, AMD Ryzen, Apple M ve Snapdragon X işlemciler ile RTX/GTX/RX/Arc ekran kartlarını tanır, RAM'i VRAM'den ayırır.
2. **Puanlama:** oyun, yazılım, video, ofis veya genel kullanıma göre ağırlık verir.
3. **Seçim:** hem daha pahalı hem daha yavaş olan ilanları eler.

PC ve mobil sürüm aynı motoru (`src/engine`) kullanır:

| | PC sürümü | Mobil sürüm |
|---|---|---|
| Arayüz | Tarayıcı (`web/`) | Expo / React Native (`App.js`, `src/ui/`) |
| Backend | Yerel Node.js sunucusu (`server/`) | Supabase (`supabase/`) |
| Veri | `~/.pc-onerici/veri.json` | Postgres + Row Level Security |
| Ödeme onayı | Polar'ı düzenli sorgulama | İmzalı webhook |
| 2FA (TOTP) | Zorunlu | Zorunlu |

### Arama örnekleri

| Yazdığın | Uygulamanın anladığı |
|---|---|
| `60 bine oyun laptopu` | en çok 60 bin TL, oyun, laptop |
| `40-60 bin arası yazılım için laptop` | 40–60 bin TL, yazılım, laptop |
| `en az 16 gb ram 1 tb ssd ofis bilgisayarı 30 bin` | en çok 30 bin TL, ofis/okul, 16 GB+ RAM, 1 TB+ SSD |
| `en az rtx 4060 masaüstü 70 bin` | en çok 70 bin TL, masaüstü, RTX 4060 ve üstü |
| `14 inç hafif lenovo laptop 45 bin` | en çok 45 bin TL, laptop, 13–14", Lenovo |

### Puan ağırlıkları

| Amaç | İşlemci | Ekran kartı | RAM | SSD |
|---|---:|---:|---:|---:|
| Genel | %36 | %34 | %18 | %12 |
| Oyun | %22 | %60 | %10 | %8 |
| Yazılım | %45 | %8 | %30 | %17 |
| Video/Tasarım | %35 | %35 | %20 | %10 |
| Ofis/Okul | %45 | %5 | %30 | %20 |

Oyun seçilince dahili ekran kartlı bilgisayarlar listeden çıkarılır. Ağırlıklar `src/engine/score.js`, benchmark puanları `src/data/benchmarks.js` dosyasındadır.

## 📱 Mobil sürüm

1. **Supabase:** yeni bir proje aç ve SQL Editor'da `supabase/migrations/001_schema.sql` dosyasını çalıştır.
2. **Edge Functions:** `create-checkout` ve `polar-webhook` fonksiyonlarını yükle, ikisinde de **Verify JWT** ayarını kapat (doğrulama kodun içinde yapılır).
3. **Polar sandbox:** aylık bir ürün, `checkouts:write` yetkili bir token ve şu adrese giden bir webhook oluştur: `https://<proje>.supabase.co/functions/v1/polar-webhook` (format *Raw*, olaylar `order.paid` ve `subscription.*`).
4. **Supabase secrets:** `POLAR_ACCESS_TOKEN`, `POLAR_PRODUCT_ID`, `POLAR_WEBHOOK_SECRET`.
5. **Uygulama:** proje adresini ve *publishable* anahtarı `src/config.js` dosyasına yaz, `npm install` ve `npx expo start` çalıştır. Alternatif olarak `snack/App.js` dosyasını [Expo Snack](https://snack.expo.dev)'e yapıştır.

> [!WARNING]
> `service_role` gibi gizli anahtarları asla `src/config.js` içine yazma.

## 🔒 Güvenlik

- **PC:** şifreler scrypt ile özetlenir, oturum çerezi HttpOnly ve SameSite=Strict'tir, giriş denemeleri sınırlıdır. Sunucu yalnızca `127.0.0.1` üzerinden dinler.
- **PC'de 2FA:** hesap açarken Google/Microsoft Authenticator gibi bir uygulama bağlanır, her yeni girişte 6 haneli kod istenir. Misafir kullanımda gerekmez.
- **Mobil:** 2FA zorunludur, tablolar Row Level Security ile korunur, webhook imzaları HMAC-SHA256 ile doğrulanır.

- **PC'de saklanan veriler:** hesaplar, favoriler, fiyat geçmişi ve Ayarlar'a girilen Polar anahtarı `veri.json` dosyasında durur. Dosya şifrelenmez; başkalarıyla paylaşma. Şifrelerin kendisi değil, yalnızca özetleri kaydedilir.

## ⚙️ PC sürümü ayarları

Hepsi isteğe bağlıdır ve ortam değişkeni olarak verilir:

| Değişken | Ne yapar | Varsayılan |
|---|---|---|
| `PORT` | Başlangıç portu; doluysa sıradaki 20 port denenir | `5173` |
| `NO_OPEN` | Doluysa tarayıcı kendiliğinden açılmaz | boş |
| `PCO_DATA` | Veri dosyasının yolu | `~/.pc-onerici/veri.json` |
| `POLAR_API_URL` | Polar API adresi | `https://sandbox-api.polar.sh` |
| `PCO_FAKE_SHOP` | Test: mağaza yerine örnek ilanları kullanır | boş |
| `PCO_FAKE_POLAR` | Test: yerel, sahte ödeme sayfası açar | boş |

Mağazalara ve Polar'a bağlanmadan denemek için (PowerShell):

```powershell
$env:PCO_FAKE_SHOP="1"; $env:PCO_FAKE_POLAR="1"; $env:PCO_DATA="$env:TEMP\pco-test.json"; node server.js
```

Sahte ödeme için Ayarlar'a Polar anahtarı olarak `polar_oat_test` yaz.

## 🧪 Testler

```bash
npm test           # birim testleri
npm run accuracy   # başlık okuma doğruluğu (42 etiketli başlık)
npm run test:ui    # sahte React Native + Supabase ile mobil arayüz testi
npm run test:web   # Playwright ile tarayıcı testi (sunucu ayrıca başlatılmalı)
```

`npm test` için **Node.js 22.18+** gerekir, çünkü webhook testleri TypeScript dosyalarını doğrudan yükler.

## 📁 Proje yapısı

```text
server.js, server/   PC sunucusu: hesap, oturum, Polar, bildirimler
web/                 PC arayüzü
App.js, src/ui/      Mobil arayüz
src/engine/          Başlık okuma, puanlama, doğal dil araması
src/services/        İlan çekme ve Supabase bağlantısı
src/data/            Benchmark tabloları ve örnek ilanlar
supabase/            Veritabanı şeması ve Edge Functions
snack/               Expo Snack için tek dosyalık sürüm
scripts/, tests/     Yardımcı betikler ve testler
```

## ⚠️ Sınırlamalar

- Puanlar ve FPS değerleri yaklaşıktır (±%25).
- Mağazalar sayfa yapısını değiştirirse veya istekleri engellerse ilan çekme bozulabilir. Hepsiburada botları sık engeller.
- Premium kısıtlamaları istemcide uygulanır; gerçek bir ürün için sunucuda da denetlenmelidir.

- PC sürümünde favori sınırını ve fiyat geçmişini yerel sunucu da denetler; mağaza, sayfa sayısı ve FPS kısıtlamaları yalnızca arayüzdedir.

Bu proje Trendyol veya Hepsiburada ile bağlantılı değildir.
