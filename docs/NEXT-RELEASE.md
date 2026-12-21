# Sonraki sürüm notları (2.2.1 / 2.3)

Bir sonraki mağaza sürümünde yapılacak ve birlikte gönderilecek işler. Her madde yayına çıktığında işaretlenir.

## Kodu hazır, sadece yayın bekliyor
- [x] **Günün Sözü paylaşım görselinden workers.dev linki kaldırıldı** (21 Aralık 2026, commit `6045945`, main).
  Link artık yalnızca paylaşım metninde duruyor. Mobil uygulamadaki bir değişiklik olduğu için kullanıcılara yeni sürümle ulaşacak.

## Yapılacak
- [ ] **OTA güncelleme (expo-updates):** Kurulursa küçük ekran ve metin düzeltmeleri mağaza incelemesi beklemeden telefonlara gider. Yeni bir native bağımlılık eklendiği için bunu da bir mağaza sürümü taşımalı.
- [ ] **Play test kanalları:** Eski etkin 1.0 ve 2.0.0 paketlerini güncel paketle değiştirmek ya da bu sürümleri durdurmak. Böylece Play'in "AD_ID izni yok" uyarısı kalıcı olarak kapanır. Bkz. `RELEASE-ADS-CHECKLIST.md` B3.
- [ ] **ASO (App Store / Play):**
  - Yeni TR ve EN alt başlıklar, arama kelimeleriyle ("Günlük anket ve oylama" / "Daily poll: world's opinion").
  - Anahtar kelime alanlarının yeniden düzenlenmesi.
  - Ekran görüntülerinde daha büyük ve kontrastlı başlıklar; dünya haritası ekranı ilk sırada.
  - Uygulama içi ekran kaydından App Preview videosu.
  - İsteğe bağlı header görseli.
  - Anahtar kelime verisi için Apple Search Ads Basic denemesi.
- [ ] **AB/İngiltere/İsviçre rıza mesajı (AdMob CMP):** Uygulamada Google UMP SDK zaten var (`mobile/src/services/ads.ts`, `AdsConsent.gatherConsent`).
  Eksik olan, AdMob → Gizlilik ve mesajlaşma bölümünde GDPR (AB tüzükleri) mesajının oluşturulup yayınlanması. Bu bir AdMob ayarı; kod değişikliği gerekmeyebilir. Önce doğrulanmalı. Mesaj yayınlanınca test cihazında AEA konumuyla rıza formu kontrol edilmeli.
- [ ] **Aynı günün istatistikleri herkese açık okunabiliyor:** 2.1'den 2.2'ye ertelenmişti ve hâlâ açık.

## Yayın öncesi
- `npm run release-check` (mobile/) geçmeli. EAS production build'de bu kontrol kendiliğinden çalışır.
- `docs/RELEASE-ADS-CHECKLIST.md` B ve C bölümleri elle kontrol edilmeli.
