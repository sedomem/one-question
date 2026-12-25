# Sürüm ve reklam kontrol listesi (her mağaza sürümünden önce)

Bu liste, şimdiye kadar yaşanan reklam ve mağaza sorunlarından çıkarıldı. Bir maddeyi atlarsan tarihli bir not düş.

## A. Otomatik (build'i durdurur)
`mobile/scripts/release-check.mjs` yerelde `npm run release-check` ile çalışır. EAS'ta production build'lerde `eas-build-post-install` aşamasında kendiliğinden çalışır ve bir sorun bulursa build'i durdurur. Kontrol ettikleri:
- Android'de `com.google.android.gms.permission.AD_ID` izni var ve engellenmemiş. Bu, Play'in "reklam kimliği beyanı" hatasını önler.
- Production'da AdMob app ve birim kimliklerinin hiçbiri Google test kimliği (`3940256099942544`) değil ve hepsi tek yayıncı kimliğine bağlı.
- `store/app-ads.txt` dosyası aynı yayıncı kimliğini içeriyor.
- iOS'ta ATT metni (NSUserTrackingUsageDescription), SKAdNetwork listesi (≥40) ve privacy manifest var. Eksikse ITMS-91064 riski doğar.
- Sürüm biçimi geçerli; build numarasını EAS otomatik artırıyor.
- `--online` ile çalıştırılınca: canlı `…workers.dev/app-ads.txt` doğru içeriği veriyor.

## B. Mağaza ve AdMob (elle, her sürümde)
1. **App Store Connect:** Yeni sürümde Pazarlama URL'si `https://still-dawn-6f56.sedomem.workers.dev` olmalı. AdMob, app-ads.txt dosyasını bu adresin kökünde arıyor.
2. **App Store Connect:** TR ve EN "What's New" metnini yazdıktan sonra alanın değerini oku. Otomatik doldurma bazen eski metinde kalabiliyor; alanı tıklayıp tamamen seçip yeniden yazmak gerekiyor.
3. **Play Console:** Sürüm incelemesinde "AD_ID izni yok" hatası çıkarsa önce yeni paketin izinlerine bak (App bundle explorer → İzinler). Hata eski bir **etkin** pakette olabilir; 2.2.0'da 1.0 ve 2.0.0 test kanallarında etkindi. Yeni paket izni içeriyorsa hatayı bu sürüm için yoksay. Kalıcı çözüm: eski test kanallarındaki paketleri yeni sürümle değiştir.
4. **Play Console:** "Yönetilen yayınlama" açık. Google onayladıktan sonra Yayın özeti'nden **Yayınla** demek gerekiyor; kendiliğinden yayına çıkmıyor.
5. **AdMob:** iOS ve Android uygulamalarının ikisi de mağazaya bağlı ve "Hazır" olmalı. iOS doğrulaması sürüm yayına çıktıktan 24–48 saat sonra "Güncellemeleri kontrol edin" ile yeniden taranmalı.
6. **AdMob:** Ödüllü reklam birimlerinde SSV geri çağırma adresi `https://still-dawn-6f56.sedomem.workers.dev/v1/admob/ssv` olmalı.

## C. Ücretli reklam kampanyaları (Meta / Google Ads)
1. **Hedef link Türkiye'deki mobil operatörlerden açılmalı.** `*.pages.dev` adresinde görülen zaman aşımlarının kaynağı sonradan bir şirket mobil hattı çıktı (22 Aralık 2026); operatör engeli olduğu kanıtlanmış değil. Yine de hedef linki yayından önce gerçek mobil bağlantılarda (mümkünse farklı operatörlerde, Wi-Fi kapalı) test et.
2. **Meta trafik kampanyası:** App Store linkini kabul etmiyor (#1487810). Android için Google Play linki çalışıyor, iOS için ara sayfa gerekiyor. Uygulama yükleme kampanyası açılırsa mağaza linkleri doğrudan kullanılabilir.
3. **Meta:** Yeni reklam ya da kopyada "Advantage+ kreatif" ve "AI metin varyasyonları" kapatılmalı; kopyalamada yeniden açılıyorlar.
4. **Yayın sonrası:** Reklamı telefonda gerçek Instagram'da aç → linke dokun → mağaza açılıyor mu? Bu yapılmadan kampanya "tamam" sayılmaz.
5. **Görünen bağlantı:** Hedef linkle aynı alan adını göstermeli.
