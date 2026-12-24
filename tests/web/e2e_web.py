# PC (tarayıcı) sürümünün uçtan uca testi: gerçek Chromium + yerel sunucu + sahte mağaza + sahte Polar.
# Çalıştırma:
#   PCO_FAKE_SHOP=1 PCO_FAKE_POLAR=1 PCO_DATA=/tmp/pco-test/veri.json NO_OPEN=1 PORT=5199 node server.js &
#   python3 tests/web/e2e_web.py
import base64, hmac, hashlib, os, struct, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:5199')
fails = 0
def check(name, cond):
    global fails
    print(('✓ ' if cond else '✗ ') + name)
    if not cond: fails += 1

def totp(secret, offset=0):
    key = base64.b32decode(secret.replace(' ', '') + '=' * (-len(secret.replace(' ', '')) % 8))
    step = int(time.time() // 30) + offset
    h = hmac.new(key, struct.pack('>Q', step), hashlib.sha1).digest()
    o = h[-1] & 15
    return str((struct.unpack('>I', h[o:o + 4])[0] & 0x7fffffff) % 1000000).zfill(6)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errors.append(m.text))

    page.goto(BASE); page.wait_for_selector('text=Hoş geldin')
    check('açılışta giriş ekranı', page.is_visible('text=Giriş yapmadan dene'))

    # --- misafir ---
    page.click('text=Giriş yapmadan dene'); page.wait_for_selector('text=Ne arıyorsun?')
    page.fill('#q', '60 bine oyun laptopu'); page.click('text=Anla ve öner')
    page.wait_for_selector('text=En Güçlü', timeout=15000)
    body = page.inner_text('main')
    check('misafir: canlı sonuçlar + 3 öneri', 'Trendyol:' in body and 'Fiyat / Performans' in body and 'Dengeli Seçim' in body)
    check('misafir: FPS kilitli, Hepsiburada taranmadı', "Tahmini oyun FPS'i Premium'da" in body and 'Hepsiburada:' not in body)

    # --- kayıt + 2FA ---
    page.click('nav >> text=Hesap'); page.click('text=Giriş yap / Kayıt ol')
    page.click('button[data-v=signup]')
    page.fill('#email', 'arda@test.com'); page.fill('#pw', 'kisa1'); page.click('text=Hesap oluştur')
    time.sleep(0.3)
    page.fill('#pw', 'gizli1234'); page.click('text=Hesap oluştur')
    page.wait_for_selector('img.qr', timeout=10000)
    secret = page.inner_text('.secret')
    check('2FA: gerçek QR + anahtar', page.locator('img.qr').get_attribute('src').startswith('data:image/') and len(secret.replace(' ', '')) == 32)
    page.screenshot(path='/tmp/web_enroll.png')
    page.fill('#code', '000000'); page.click('text=Doğrula ve etkinleştir'); page.wait_for_selector('.err')
    check('2FA: yanlış kod reddedilir', 'Kod hatalı' in page.inner_text('.err'))
    page.fill('#code', totp(secret)); page.click('text=Doğrula ve etkinleştir')
    page.wait_for_selector('header >> text=ÜCRETSİZ', timeout=10000)
    check('2FA: doğru kodla giriş', True)

    # --- arama + favori ---
    page.click('nav >> text=Ara'); page.click('text=Bilgisayar Öner'); page.wait_for_selector('text=En Güçlü', timeout=15000)
    page.locator('button.fav').first.click(); time.sleep(0.4)
    check('favori kaydedildi', page.evaluate("fetch('/api/favorites').then(r=>r.json()).then(x=>x.length)") == 1)

    # --- Polar bağlı değilken Premium ---
    page.click('nav >> text=Hesap'); page.click("text=Premium'a geç")
    page.wait_for_selector('text=Ödeme ayarı (Polar)')
    check('Polar bağlı değilken ayarlara yönlendirir', page.is_visible('text=bağlı değil'))
    page.fill('#polar-token', 'polar_oat_yanlis'); page.click('form >> text=Kaydet'); page.wait_for_selector('.err')
    check('yanlış Polar anahtarı anlaşılır hata verir', 'anahtarı geçersiz' in page.inner_text('.err'))
    page.fill('#polar-token', 'polar_oat_test'); page.click('form >> text=Kaydet')
    page.wait_for_selector('.toast.success', timeout=5000)
    check('Polar bağlandı', 'Polar bağlandı' in page.inner_text('#toast'))
    page.screenshot(path='/tmp/web_settings_ok.png')

    # --- ödeme ---
    page.click('nav >> text=Hesap')
    with ctx.expect_page() as pop:
        page.click("text=Premium'a geç")
    polar_tab = pop.value
    polar_tab.wait_for_selector('#pay', timeout=10000)
    check('Polar ödeme sayfası yeni sekmede açıldı', 'sahte-polar/co_' in polar_tab.url)
    polar_tab.click('#pay'); polar_tab.wait_for_selector('#ok')
    page.bring_to_front()
    page.wait_for_selector('.toast.payment', timeout=10000)
    check('ödeme onaylanınca bildirim geldi', 'Ödeme alındı' in page.inner_text('#toast') and '4.99 USD' in page.inner_text('#toast'))
    check('PREMIUM aktif', page.is_visible('header >> text=PREMIUM') and page.is_visible('text=Premium üyesin'))
    check('bildirim listede', 'Polar tarafından onaylandı' in page.inner_text('main'))
    page.screenshot(path='/tmp/web_payment.png')

    # --- premium arama ---
    page.click('nav >> text=Ara'); page.click('text=Bilgisayar Öner'); page.wait_for_selector('text=En Güçlü', timeout=15000)
    time.sleep(0.5)
    body = page.inner_text('main')
    check('premium: Hepsiburada da denendi', 'Hepsiburada: alınamadı' in body)
    check('premium: FPS ve fiyat takibi', 'Cyberpunk 2077' in body and 'Fiyat takibi bugün başladı' in body)
    page.screenshot(path='/tmp/web_results_premium.png', full_page=True)

    page.click('text=Tüm uygun bilgisayarlar'); page.click('button.round >> nth=0'); page.click('button.round >> nth=1')
    check('iki ürün karşılaştırması', page.is_visible('text=Seçtiğin iki bilgisayar'))
    page.click('text=Doğruluk kontrolü'); page.click('text=✓ Doğru >> nth=0'); time.sleep(0.4)
    page.click('nav >> text=Hesap'); check('doğruluk yüzdesi', '%100' in page.inner_text('main'))

    # --- çıkış → giriş → 2FA ---
    page.click('text=Çıkış yap'); page.wait_for_selector('text=Hoş geldin', timeout=5000)
    page.fill('#email', 'arda@test.com'); page.fill('#pw', 'gizli1234'); page.click('form >> text=Giriş yap')
    page.wait_for_selector('text=Doğrulama kodu', timeout=5000)
    page.fill('#code', totp(secret, 1)); page.click('form >> text=Giriş yap')
    page.wait_for_selector('header >> text=PREMIUM', timeout=5000)
    check('yeniden giriş + 2FA, Premium kalıcı', True)
    check('tarayıcı konsolunda hata yok', not errors or print('HATALAR:', errors))
    b.close()
sys.exit(1 if fails else 0)
