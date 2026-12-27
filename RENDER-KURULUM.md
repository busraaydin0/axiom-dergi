# Axiom'u Render'a yükleme

1. **GitHub:** https://github.com adresinde hesap açın, **private** (gizli) bir depo oluşturun. Bu klasörün içeriğini yükleyin; `render.yaml` deponun en üstünde olmalı. `node_modules`, `data.sqlite`, `data.sqlite.secret` ve `uploads` içindeki dosyalar **yüklenmemeli**.
2. **Render:** https://render.com adresinde GitHub ile giriş yapın.
3. **New → Blueprint** seçip depoyu bağlayın. Ayarlar `render.yaml` dosyasından gelir.
4. Sorulunca `ADMIN_EMAIL` ve `ADMIN_PASSWORD` (en az 10 karakter, başka yerde kullanmadığınız) değerlerini girin.
5. Kurulum bitince Render'ın verdiği `https://….onrender.com` adresini telefonda açın.

## İlk girişten sonra
- **Admin → Sayfa & Duyurular:** künye. **Sistem Ayarları:** ISSN ve DOI kısaltması.
- **Sayılar / Yayın:** ilk sayıyı ekleyin.
- Yazarlar siteden kayıt olur; hakemlik başvurularını admin onaylar, editörleri admin ekler.

## Ücretsiz planın sınırları (27.12.2026'da Render belgelerinden)
- 15 dakika ziyaret olmazsa uyur; sonraki açılış yaklaşık 1 dakika sürer.
- Uyuyunca, yeniden başlayınca veya güncellenince **tüm kayıtlar ve yüklenen dosyalar silinir**; yalnızca admin hesabı yeniden oluşur.
- Kalıcı kayıt: aylık 7 $ plan + GB başına 0,25 $ disk. `render.yaml` sonundaki açıklamayı uygulayın.
