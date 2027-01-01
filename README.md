# Axiom — Hakemli Dergi Yayın ve Editoryal Yönetim Sistemi

Akademik dergiler için makale gönderiminden DOI'li yayına kadar uçtan uca iş akışı.
Tüm veriler kurgusaldır; marka, logo ve metinler özgündür.

## Teknoloji
- **Frontend:** React 19 + Vite + Tailwind CSS 3 + React Router
- **Backend:** Node.js 22 + Express 4 (JWT, bcrypt, multer 2)
- **Veritabanı:** SQLite (Node'un yerleşik `node:sqlite` modülü; ek derleme gerekmez)

## Çalıştırma
```bash
# 1) API (http://localhost:4000) — ilk açılışta şema + örnek veri otomatik yüklenir
cd server && npm install && npm start

# 2) Arayüz (http://localhost:5173) — /api isteklerini 4000'e yönlendirir
cd client && npm install && npm run dev

# Uçtan uca API testi (geçici DB ve yükleme klasörü kullanır)
cd server && npm test
```
Demo hesaplar (şifre `demo1234`): `yazar@` · `hakem1@` · `hakem2@` · `editor@` · `admin@` + `ornek.org`

## İnternete yükleme
Adımlar: [RENDER-KURULUM.md](RENDER-KURULUM.md). Canlıda tek uygulama çalışır: sunucu, derlenmiş arayüzü de yayınlar.

## Klasör yapısı
```
server/src/
  db/            schema.sql, index.js (bağlantı, tx/SAVEPOINT, ayar yardımcıları), seed.js
  middleware/    auth.js (JWT, requireRole)
  services/      stateMachine.js  ← durum geçişlerinin TEK yetkili noktası
                 mailService.js   ← şablon + giden kutusu; mailTransport.js ← SMTP / Brevo
                 crossrefService.js, zenodoService.js (simülasyon)
  routes/        auth, public, author, reviewer, editor, admin
server/test/e2e.js
client/src/
  api/           client.js (fetch + token), constants.js (durum/rol etiketleri)
  context/       AuthContext.jsx
  layouts/       PublicLayout (vitrin), DashboardLayout (rol bazlı yan menü + RoleGate)
  components/    ui.jsx (StatusBadge, Table, Field, useFetch, useAction …)
  pages/         public/ author/ reviewer/ editor/ admin/ Profile.jsx
```

## Makale durum makinesi
```
Gönderildi ─► Editör İncelemesinde ─► Hakem Atandı ─► Değerlendirmede ─┬─► Kabul ─► Yayında
     ▲                │  ▲                 │                          ├─► Revizyon ─┐
     └────────────────┼──┴─────────────────┘ (hakem reddederse)       └─► Red       │
     └──────────────────────── (yazar revizyon yükler: v+1) ◄─────────────────────┘
```
Geçişler `stateMachine.js` içindeki `TRANSITIONS` tablosunda tanımlıdır; her geçiş
`article_events` tablosuna (kim, ne zaman, not) yazılır. Geçersiz geçiş `409` döner.

## Roller ve yetkiler
| Rol | Yapabildikleri |
|---|---|
| Yazar | Kayıt/profil, makale gönderimi (dosya veya metin), durum takibi, anonim hakem yorumlarını görme, revizyon yükleme |
| Hakem | Daveti kabul/red, kabulden sonra metni görme, puan (1-10) + öneri + yorum girme |
| Editör | Kuyruk, incelemeye alma, uzmanlık eşleşmeli hakem atama, karar (kabul/red/revizyon), sayıya dahil edip yayınlama, sayı yönetimi |
| Genel Admin | Sayfa/duyuru/künye, mail şablonları + giden kutusu, editör/kullanıcı-rol yönetimi, sistem ayarları, Crossref & Zenodo ekranları |

Admin her role erişebilir. Bir kullanıcı birden fazla role sahip olabilir (`user_roles`).

## Güvenlik / etik tasarım kararları
- **Çift kör:** Hakeme yazar kimliği, yazara hakem kimliği gösterilmez; editöre özel hakem notu yazara sızmaz. Hakem, daveti kabul etmeden metni göremez.
- Hakem adı yalnızca editörün gördüğü `internal_note` alanına yazılır; hakem dosyayı tarafsız adla indirir. Dosyanın **içindeki** ad/kurum bilgisi otomatik silinmez.
- Kabul için en az bir tamamlanmış değerlendirme gerekir; karardan sonra değerlendirme kapanır.
- Hakemlik başvurusu admin onayı ister. Hatalı girişler sınırlandırılır.
- Her gönderim `article_versions` tablosunda saklanır; yayımlanan tam metin herkese açıktır.
- Editör ve admin kendi makalesini editör panelinde göremez, yönetemez; başka bir editör gerekir.
- Yazar kendi makalesine hakem atanamaz; aynı hakem aynı tura iki kez atanamaz.
- Gizli ayarlar (SMTP şifresi, Crossref şifresi, Zenodo token) API'de `********` ile maskelenir.
- Pasif kullanıcı giriş yapamaz; admin kendi yetkisini kaldıramaz.

## Editoryal kolaylıklar
- **Onay penceresi:** Hakeme gönderme, karar, yayınlama ve hakem değerlendirmesi öncesi "Emin misiniz?" diye sorulur; kazara onayı önlemek için basit bir işlem sorusu yanıtlanır.
- **Çoklu davet:** Hakemler isim, uzmanlık veya kurumla aranır; birden fazlası tek seferde davet edilir.
- **Yanıtsız davet:** Varsayılan 7 gün sonra hatırlatma maili gider, 7 gün daha yanıt gelmezse davet kapanır ve editör uyarılır (`services/assignments.js`). Kontrol açılışta ve saatte bir çalışır; süreler ve sıradaki hakemi otomatik davet etme Sistem Ayarları'ndadır.
- **Mailler:** Her şablonun otomatik gönderimi açılıp kapatılabilir; editör, işlem sırasında yazara mail gidip gitmeyeceğini seçer. Yöneticinin eklediği şablonlar makale sayfasından elle gönderilir.
- **Doğrudan ret:** Editör, hakeme göndermeden hazır gerekçelerle reddedebilir.
- **Menü:** Sayfaların menüde görünmesi, sırası ve açılır menü grubu Sayfa & Duyurular'dan, ana sayfa yazıları Sistem Ayarları'ndan değişir.

## Gerçek mail gönderimi
Varsayılan olarak kapalıdır: mailler yalnızca Admin → Mail Şablonları altındaki giden kutusunda görünür. Açmak için Admin → Sistem Ayarları → Mail gönderimi bölümünü doldurup modu `live` yapın, sonra Mail Şablonları sayfasından deneme maili gönderin.
- **Gönderim yolu:** `smtp` (herhangi bir mail sunucusu) veya `brevo` (web API'si). Render'ın ücretsiz planı SMTP portlarını kapattığı için orada `brevo` kullanın.
- **Ortam değişkenleri** panel ayarından önceliklidir: `MAIL_MODE`, `MAIL_PROVIDER`, `MAIL_FROM`, `BREVO_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`. Şifre ve anahtarları depoya yazmayın.
- Hatalı gönderim 3 kez denenir, sonra "Gönderilemedi" olur ve panelden yeniden denenebilir. `ornek.org` gibi örnek adreslere gerçek mail gitmez.

## Simülasyon (dış ağ yok)
- **Crossref:** DOI (`önek/kısaltma.yıl.id`) üretir ve Crossref 5.3.1 biçiminde deposit XML'i hazırlar.
- **Zenodo:** Deposition metadata'sı oluşturur, sahte kayıt ID/URL'si döner.
- Her çağrı `integration_logs` tablosuna istek/yanıtla kaydedilir. `settings.*_mode = simulate` varsayılandır.

## Bilinen sınırlamalar (prototip)
- Yüklenen dosyalar yerel `server/uploads` klasöründe tutulur.
- `JWT_SECRET` verilmezse kuruluma özel rastgele anahtar üretilip `server/data.sqlite.secret` dosyasında saklanır; bu dosyayı paylaşmayın.
- Canlı kurulumda `NODE_ENV=production`, `ADMIN_EMAIL` ve `ADMIN_PASSWORD` tanımlayıp boş veritabanıyla başlayın; demo hesaplar oluşturulmaz.
- Şifre sıfırlama, e-posta doğrulama ve gerçek zamanlı bildirim yoktur.
