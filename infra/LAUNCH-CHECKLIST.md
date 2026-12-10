# One Question v2 — Yayın Kontrol Listesi

Sırayla ilerle. ✋ = senin yapman gereken (hesap girişi/onay gerektirir), 🤖 = ben yapabilirim.

## 0. Hemen (paralel bekleme süreleri var)
- [ ] ✋ **Play yükleme anahtarı sıfırlama**: Play Console → One Question → Test ve yayınla → Uygulama bütünlüğü → Uygulama imzalama → "Yükleme anahtarı sıfırlama isteğinde bulun" → sebep: "Anahtarı kaybettim" → `upload_certificate.pem` dosyasını yükle. Google onayı birkaç gün sürer.
- [ ] ✋ `upload-keystore.jks` ve `keystore-credentials.txt` dosyalarını güvenli yere (şifre yöneticisi + yedek) kaydet. **Kaybedersen yeniden sıfırlama gerekir. GitHub'a koyma.**

## 1. Firebase (one-question-8e3bc)
- [ ] ✋ Authentication → Sign-in method: **Google** aç, **Apple** aç, **E-posta/Şifre** aç (sadece admin paneli için).
- [ ] ✋ Authentication → Users → Kullanıcı ekle: `sedomem@gmail.com` + güçlü şifre (admin paneli girişi).
- [ ] ✋ Proje ayarları → Uygulama ekle → **Android** (`com.sedomem.onequestion`). SHA-1 olarak iki parmak izini ekle: yeni yükleme anahtarı (`fingerprints.txt`) ve Play Console → Uygulama imzalama sayfasındaki "Uygulama imzalama anahtarı sertifikası" SHA-1. Google girişi bunlar olmadan çalışmaz.
- [ ] ✋ Proje ayarları → Uygulama ekle → **iOS** (`com.sedomem.onequestion`).
- [ ] ✋ Proje ayarları → Hizmet hesapları → "Yeni özel anahtar oluştur" → JSON dosyası (Worker secret `FIREBASE_SA_JSON` olacak; kimseyle paylaşma).
- [ ] ⏸ `firestore.rules` / `firestore.indexes.json` yayını → **8. adıma taşındı** (2.0 mağazalarda yayında olduktan sonra).

## 2. Google Cloud (Firebase ile aynı proje)
- [ ] ✋ APIs & Services → Credentials: Firebase'in oluşturduğu **Web client ID** ve **iOS client ID** değerlerini bana ver (Google girişi için).

## 3. AdMob
- [ ] ✋ admob.google.com hesabı → Android ve iOS uygulamalarını ekle (mağazadaki uygulamaya bağla).
- [ ] ✋ Her platform için 3 birim: Ödüllü "Soru öner", Ödüllü "Seri dondurma", Banner. Ödüllü birimlerde **Sunucu tarafı doğrulama** URL'si: `https://still-dawn-6f56.sedomem.workers.dev/v1/admob/ssv`
- [ ] ✋ Gizlilik ve mesajlaşma → GDPR rıza mesajı + iOS IDFA açıklama mesajı oluştur ve yayınla.
- [ ] ✋ Yayıncı kimliğini (`pub-...`) ve birim kimliklerini bana ver → `app-ads.txt` ve uygulama ayarlarını güncellerim.

## 4. Cloudflare Worker
- [ ] 🤖 KV namespace oluştur, secret'ları ekle (`FIREBASE_SA_JSON`, `ANTHROPIC_API_KEY`), deploy. Cloudflare girişin gerekir.
- [ ] ✋ Apple Developer → Keys → "Sign in with Apple" etkin yeni anahtar (App ID `com.sedomem.onequestion`) → `.p8` dosyasını indir (tek sefer), Key ID'yi not et.
- [ ] 🤖 Worker secret'ları `APPLE_KEY_ID` ve `APPLE_PRIVATE_KEY` (.p8 içeriği) ekle — hesap silmede Apple token iptali için (App Store kuralı 5.1.1(v)). Eksikse iptal atlanır, silme yine çalışır.
- [ ] ✋ Admin paneline gir → "Yönetici yap" → ilk 14 günün sorularını takvime ekle (AI üretici var).

## 5. Expo / EAS
- [ ] ✋ expo.dev hesabı aç, bana erişim ver (veya `eas login` için bilgilerle birlikte çalışırız).
- [ ] 🤖 `eas init`, Android kimlik bilgilerine yeni keystore'u yükle (`eas credentials`), FCM V1 servis hesabı anahtarını ekle (Android push için).
- [ ] 🤖 iOS: EAS Apple hesabına bağlanır, sertifikaları kendisi üretir (Apple girişini sen onaylarsın).
- [ ] 🤖 Sürüm numaraları artık EAS'te (`appVersionSource: remote`). İlk production build'den önce: `eas build:version:set -p android` → versionCode = Play Console'daki mevcut en yüksek versionCode'dan **büyük** bir değer; `eas build:version:set -p ios` → buildNumber **1**. Sonrasında `autoIncrement` her production build'de artırır.

## 6. App Store Connect
- [ ] ✋ Yeni uygulama: bundle id `com.sedomem.onequestion`, Sign in with Apple yeteneği açık.
- [ ] 🤖 Açıklamalar, anahtar kelimeler, gizlilik etiketleri, inceleme notları (`store/` klasöründe hazır).

## 7. Play Console (anahtar sıfırlama onaylandıktan sonra)
- [ ] 🤖 Veri güvenliği formu, reklam beyanı, içerik derecelendirmesi, hedef kitle (13+), mağaza metinleri ve görselleri güncelle (`store/compliance`).
- [ ] 🤖 Web sitesi alanı: `https://still-dawn-6f56.sedomem.workers.dev` (app-ads.txt için şart). Gizlilik URL'si: `/legal/privacy`, hesap silme URL'si: `/legal/delete-account`.
- [ ] 🤖 2.0.0 sürümünü (versionCode: EAS remote, `build:version:set` ile ayarlanmış; API 36) üretime yükle → inceleme.

## 8. 2.0 yayına girdikten sonra (Play üretim %100 + App Store yayında)
- [ ] 🤖 `firestore.rules` ve `firestore.indexes.json` yayınla (onayınla). **NOT before 2.0 is live — v1 depends on old rules.** 2.0'dan önce yayınlanırsa mağazadaki 1.0 kullanıcıları bozulur. Eski 1.0 cevapları yeni kurallarda görünmez; yeni sürüm temiz başlar.

## Sonra
- [ ] Ekran görüntüleri (gerçek uygulamadan, `store/listing` başlık planıyla).
- [ ] İlk 30 günlük soru takvimi, lansman paylaşım kartları (Instagram).
