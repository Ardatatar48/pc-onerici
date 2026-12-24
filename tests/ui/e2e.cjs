// Arayüz uçtan uca testi: snack/App.js sahte React Native + sahte Supabase ile çalıştırılır.
// Kurulum: npm i -D @babel/core @babel/preset-env @babel/preset-react react@18 react-test-renderer@18
// Çalıştırma: node tests/ui/e2e.cjs            (misafir modu)
//             node tests/ui/e2e.cjs configured (giriş + 2FA + ödeme + bildirim akışı)
const babel=require('@babel/core'),fs=require('fs'),path=require('path'),Module=require('module');
const MOCKS={'react-native':'react-native.cjs','@supabase/supabase-js':'supabase-js.cjs','@react-native-async-storage/async-storage':'async-storage.cjs'};
const origResolve=Module._resolveFilename;
Module._resolveFilename=function(req,...a){ if(MOCKS[req]) return path.join(__dirname,'mocks',MOCKS[req]); return origResolve.call(this,req,...a); };
const configured=process.argv[2]==='configured';
let src=fs.readFileSync(path.join(__dirname,'../../snack/App.js'),'utf8');
if(configured) src=src.replace("https://PROJE-ID.supabase.co","https://abc.supabase.co").replace("sb_publishable_BURAYA","sb_publishable_test");
const out=babel.transformSync(src,{presets:[['@babel/preset-env',{targets:{node:'current'},modules:'commonjs'}],'@babel/preset-react'],filename:'App.js'}).code;
const tmp=path.join(require('os').tmpdir(),'pc-onerici-app.cjs'); fs.writeFileSync(tmp,out);
global.fetch=async(url)=>{ if(url.includes('public.trendyol')) return {ok:true,status:200,text:async()=>JSON.stringify({result:{products:[
 {name:'LOQ Intel Core i5-13450HX 16GB 512GB SSD RTX 4050 15.6" Laptop',brand:{name:'Lenovo'},price:{discountedPrice:42999},url:'/lenovo/loq-p-1',images:['/ty1/a.jpg']},
 {name:'TUF Gaming F15 Intel Core i7-13620H 16GB 1TB SSD RTX 4060 140W 15.6" 144Hz Laptop',brand:{name:'Asus'},price:{discountedPrice:58999},url:'/asus/tuf-p-2'},
 {name:'Victus AMD Ryzen 7 7840HS 16GB 512GB SSD RTX 4060 16.1" Laptop',brand:{name:'HP'},price:{discountedPrice:52999},url:'/hp/v-p-3'},
 {name:'Aspire 7 Intel Core i5-1335U 8GB 512GB SSD RTX 2050 15.6" Laptop',brand:{name:'Acer'},price:{discountedPrice:27999},url:'/acer/a-p-4'}]}})};
 return {ok:false,status:403,text:async()=>'blocked'};};
const React=require('react'),TR=require('react-test-renderer'),{act}=TR;
const RN=require('react-native');
const App=require(tmp).default;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let r; await act(async()=>{r=TR.create(React.createElement(App));}); await act(async()=>{await sleep(30)});
 const texts=()=>{const t=[];const w=n=>{if(!n)return;if(typeof n==='string'){t.push(n);return;}if(Array.isArray(n)){n.forEach(w);return;}w(n.children);};w(r.toJSON());return t.join('');};
 const has=s=>texts().includes(s);
 const btn=label=>{const b=r.root.findAll(n=>n.type==='TouchableOpacity').find(b=>b.findAll(x=>x.type==='Text').some(t=>[].concat(t.props.children).filter(x=>typeof x==='string').join('').includes(label)));if(!b)throw new Error('buton yok: '+label);return b;};
 const press=async l=>{await act(async()=>{btn(l).props.onPress();}); await act(async()=>{await sleep(40)});};
 const type=async(ph,v)=>{const i=r.root.findAll(n=>n.type==='TextInput').find(n=>(n.props.placeholder||'').includes(ph));if(!i)throw new Error('input yok '+ph);await act(async()=>{i.props.onChangeText(v)});};
 const check=(name,cond)=>{console.log((cond?'✓ ':'✗ ')+name); if(!cond) process.exitCode=1;};
 if(!configured){
   check('misafir modu açılır', has('MİSAFİR') && has('Sunucu ayarlanmadı'));
   await type('yazılım için','50 bine oyun laptopu'); await press('Anla ve öner'); await act(async()=>{await sleep(80)});
   check('doğal dil araması sonuç verdi', has('En Güçlü') && /Trendyol: \d+ ilan/.test(texts()));
   check('ücretsizde Hepsiburada taranmadı', !has('Hepsiburada:'));
   check('FPS Premium kilitli', has("Tahmini oyun FPS'i Premium'da"));
   await press('Hesap'); check('misafir hesap ekranı', has('Misafir modundasın'));
   await press('Giriş yap / Kayıt ol'); check('sunucu yokken uyarı', has('Sunucu ayarlanmadı'));
   return;
 }
 check('giriş ekranı açılır', has('Giriş yap') && has('Kayıt ol'));
 await press('Kayıt ol'); await type('E-posta','arda@test.com'); await type('Şifre','gizli123'); await press('Hesap oluştur'); await act(async()=>{await sleep(60)});
 check('kayıttan sonra 2FA kurulumu zorunlu', has('İki adımlı doğrulama') && has('JBSW Y3DP'));
 await press('Authenticator uygulamasında aç'); check('otpauth bağlantısı açıldı', RN.Linking._opened.some(u=>u.startsWith('otpauth://')));
 await type('123456','111111'); await press('Doğrula ve etkinleştir'); check('yanlış kod reddedilir', has('Kod hatalı'));
 await type('123456','123456'); await press('Doğrula ve etkinleştir'); await act(async()=>{await sleep(60)});
 check('doğru kodla uygulamaya girildi', has('ÜCRETSİZ') && has('Bilgisayar Öner'));
 await press('Bilgisayar Öner'); await act(async()=>{await sleep(80)});
 check('arama sonuçları', has('En Güçlü') && has('Fiyat / Performans'));
 check('fiyatlar kaydedildi', __fake.prices.length>0);
 check('TGP okundu (140W)', has('140W'));
 // favori
 const hearts=()=>r.root.findAll(n=>n.type==='TouchableOpacity').filter(b=>b.findAll(x=>x.type==='Text').some(t=>t.props.children==='🤍'));
 await act(async()=>{hearts()[0].props.onPress()}); await act(async()=>{await sleep(20)});
 check('favori eklendi', __fake.favs.length===1);
 // premium
 await press('Hesap');
 check('hesapta 2FA aktif', has('İki adımlı doğrulama aktif'));
 await press("Premium'a geç"); await act(async()=>{await sleep(30)});
 check('create-checkout çağrıldı ve Polar sayfası açıldı', __fake.invokes.includes('create-checkout') && RN.Linking._opened.includes('https://sandbox.polar.sh/checkout/polar_c_test'));
 // Polar webhook → DB → Realtime simülasyonu
 __fake.sub={user_id:'u-arda@test.com',status:'active',current_period_end:'2027-01-17T00:00:00Z'};
 const notif={id:1,kind:'payment',title:'Ödeme alındı ✓',body:'4.99 USD ödemen onaylandı. Premium üyeliğin aktif!',read:false,created_at:new Date().toISOString()};
 __fake.notifs.unshift(notif);
 await act(async()=>{__fake.handlers.subscriptions({new:__fake.sub}); __fake.handlers.notifications({new:notif});}); await act(async()=>{await sleep(20)});
 check('ödeme bildirimi (toast) çıktı', has('💳 Ödeme alındı ✓'));
 check('Premium rozeti aktif', has('⭐ PREMIUM') && has('Premium üyesin'));
 check('bildirim listede', has('4.99 USD ödemen onaylandı'));
 await press('Ara'); await press('Bilgisayar Öner'); await act(async()=>{await sleep(80)});
 check('premiumda Hepsiburada da denendi', has('Hepsiburada: alınamadı'));
 check('premiumda FPS görünür', has('Cyberpunk 2077') && !has("Premium'da"));
 check('premiumda fiyat geçmişi', has('düştü'));
 await press('Tüm uygun'); await press('Doğruluk kontrolü');
 const okBtn=r.root.findAll(n=>n.type==='TouchableOpacity').find(b=>b.findAll(x=>x.type==='Text').some(t=>t.props.children==='✓'&&t.props.style&&t.props.style.fontSize===18));
 await act(async()=>{okBtn.props.onPress()}); await act(async()=>{await sleep(20)});
 check('doğruluk geri bildirimi kaydedildi', __fake.feedback.length===1 && has('Doğru olarak işaretlendi'));
 await press('Hesap'); check('doğruluk yüzdesi hesapta', has('%100'));
 // çıkış → tekrar giriş → 2FA kodu
 await press('Çıkış yap'); await act(async()=>{await sleep(40)});
 check('çıkış yapıldı', has('Hesap oluştur')||has('Giriş yap'));
 await press('Giriş yap'); // sekme
 await type('E-posta','arda@test.com'); await type('Şifre','gizli123');
 const loginBtns=r.root.findAll(n=>n.type==='TouchableOpacity').filter(b=>b.findAll(x=>x.type==='Text').some(t=>t.props.children==='Giriş yap'));
 await act(async()=>{loginBtns[loginBtns.length-1].props.onPress()}); await act(async()=>{await sleep(60)});
 check('girişte 2FA kodu istenir', has('Doğrulama kodu'));
 await type('123456','123456'); const gb=r.root.findAll(n=>n.type==='TouchableOpacity').filter(b=>b.findAll(x=>x.type==='Text').some(t=>t.props.children==='Giriş yap'));
 await act(async()=>{gb[gb.length-1].props.onPress()}); await act(async()=>{await sleep(60)});
 check('kodla giriş tamamlandı, Premium korunur', has('⭐ PREMIUM'));
})().catch(e=>{console.error('HATA',e);process.exitCode=1;});
