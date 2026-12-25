# 2.3.0 yayın kılavuzu

Yerel yapıda yeni olanlar: ana ekran aracı (`expo-widgets`), kısa sesler (`expo-audio`), uzaktan güncelleme (`expo-updates`).
Build almadan önce `docs/RELEASE-ADS-CHECKLIST.md` de geçerli.

## 1. iOS aracı için imza (yalnız hesap sahibi yapabilir)

iOS aracı ayrı bir hedeftir ve ana uygulamayla bir App Group üzerinden veri paylaşır:

| | Kimlik |
|---|---|
| Uygulama | `com.sedomem.onequestion` |
| Araç (yeni App ID) | `com.sedomem.onequestion.widget` |
| App Group (yeni) | `group.com.sedomem.onequestion` |
| Apple takımı | `C7B48BF848` |

EAS Workflows etkileşimsiz çalışır. eas-cli 28.5.0 kaynağına göre bu modda:
- App Group oluşturulup App ID'ye **bağlanmaz** (App Store Connect API anahtarı bunu desteklemiyor).
- Araç hedefinin EAS'ta kayıtlı sertifika ataması yoksa build `MissingCredentialsNonInteractive` ile durur. API anahtarı bu ilk atamayı yapamaz.
- İlk atamadan sonra eksik ya da geçersiz profil, EAS'ta ana uygulama için kayıtlı App Store Connect **takım** anahtarıyla kendiliğinden yenilenir.

Yani build'den önce **bir kez** etkileşimli kurulum gerekir. `mobile/` içinde, terminali olan bir ortamda (GitHub Codespaces olur):

```bash
npm ci
npx eas-cli@latest login
npx eas-cli@latest credentials:configure-build --platform ios --profile production
```

1. "Log in to your Apple account?" → **Yes**. Şifreyi ve iki adımlı kodu hesap sahibi kendisi yazar.
2. Mevcut dağıtım sertifikasını yeniden kullan (yenisini üretme).
3. Çıktıda **iki hedef** de görünmeli: `OneQuestion` ve `ExpoWidgetsTarget`. Apple hesabıyla girildiğinde App Group, yeni App ID ve iki profil bu komutla oluşur.

Kontrol: developer.apple.com → Identifiers → iki App ID'de de App Groups açık ve `group.com.sedomem.onequestion` seçili. Değilse elle seç, kaydet, komutu yeniden çalıştır.

App Groups açılınca ana uygulamanın eski profili geçersiz olur. Araçla yayımlamaya karar vermeden Apple panelinde bu ayara dokunma.

## 2. Yedek yol: iOS aracı olmadan yayımla

Yukarıdaki kurulum yapılamıyorsa ya da iOS build imzada takılırsa: `mobile/eas.json` → production → `"WIDGET_IOS": "0"`.
iOS build'i araç hedefi ve App Group olmadan, 2.2.0 ile aynı imza yapısıyla çıkar. Android aracı ve diğer her şey aynı kalır.
Bu durumda App Store metninde ve ekran görüntülerinde araçtan söz etme.

## 3. Sıra

1. Sunucu 2.3.0 yayında ve eski sürümler çalışıyor (plan, Global Constraints).
2. `mobile/`: `npm ci`, `npx tsc --noEmit`, `npm test`, `npm run release-check`, `npx expo-doctor` (internet açıkken).
3. **Deneme APK'sı:** `v2.3` dalında tetik dosyasını değiştir ve gönder:
   ```bash
   mkdir -p mobile/.eas/triggers && date -u > mobile/.eas/triggers/preview-android
   git add mobile/.eas/triggers && git commit -m "preview apk" && git push origin v2.3
   ```
   Telefonda bak:
   - Uygulama açılıyor, ses çalıyor, müziği kesmiyor.
   - Araç ekleniyor (4x2, 2x2'ye küçülüyor); soru ve seri doğru; dokununca Bugün ekranı açılıyor.
   - UTC gece yarısından (TR 03:00) sonra uygulamayı açmadan "Yeni soru hazır" görünüyor.
4. App Privacy ve Data safety formlarını güncelle (`store/compliance/`).
5. Bölüm 1 tamam, ya da `WIDGET_IOS=0`.
6. `v2.3` → `main` birleştir. **Bu tek başına build başlatmaz.**
7. **Mağaza build'i ve gönderimi:** `main` üzerinde
   ```bash
   mkdir -p mobile/.eas/triggers && date -u > mobile/.eas/triggers/release-2-3-0
   git add mobile/.eas/triggers && git commit -m "release 2.3.0" && git push origin main
   ```
   Tetik dosyasını `main` dışındaki bir dala koyma: birleştirme onu main'e taşır ve yayını başlatır.
   GitHub web arayüzünde aynı dosyayı oluşturmak da yeterli. Giriş yapılmış eas-cli ile: `eas workflow:run .eas/workflows/release-2-3-0.yml`.
8. Yalnız iOS yeniden gerekirse aynı yöntemle `release-2-3-0-ios` tetik dosyasını kullan.

Android ve iOS işleri birbirinden bağımsız: iOS imzada durursa Android etkilenmez, mağazaya yarım bir şey gitmez.

## 4. Mağazada elle yapılacaklar

- **Play:** gönderim `releaseStatus: draft` ile üretim kanalına **taslak** düşer. Notları yaz, incelemeye gönder; "Yönetilen yayınlama" açık olduğu için onaydan sonra ayrıca **Yayınla** de. `completed` yapılırsa sürüm notlar ve Data safety kontrol edilmeden incelemeye gider; bu yüzden değiştirilmedi.
- **Play → App bundle explorer → İzinler:** `RECORD_AUDIO` ve `FOREGROUND_SERVICE_*` (türlü) olmamalı, `AD_ID` olmalı. Düz `FOREGROUND_SERVICE` görünebilir (aşağıdaki nota bak).
- **App Store Connect:** build seçilir, "What's New" yazılır, incelemeye gönderilir.

`FOREGROUND_SERVICE` notu: AdMob ve araç WorkManager'ı getirir; onun manifesti bu izni içerebilir (AAR burada açılıp doğrulanamadı). Play'in beyan istediği izinler türlü olanlardır ve hepsi engelli. Düz izni engellemek, WorkManager'ın Android 9-11'de ön plan işi başlatması hâlinde çökmeye yol açabileceği için engellenmedi.

## 5. Uzaktan güncelleme (OTA)

- Yalnız aynı mağaza sürümü (2.3.0) güncelleme alır. Kontrol açılışta arka planda yapılır, bir sonraki açılışta uygulanır; açılış beklemez.
- Yalnız JS, metin ve görsel değişir. Yeni paket, izin ya da `app.config.ts` yerel ayarı için mağaza sürümü gerekir.
- **`eas update`, eas.json'daki `env` değerlerini kullanmaz.** Düz komut, canlıya TEST reklam kimlikleri ve boş App Store kimliği gönderir. `mobile/` içinde hep şöyle çalıştır:
  ```bash
  npm run release-check && node -e '
  const b = require("./eas.json").build;
  require("child_process").execFileSync("npx", ["eas-cli@latest", "update", "--channel", "production", "--environment", "production", "--message", process.argv[1]],
    { stdio: "inherit", env: { ...process.env, ...b.base.env, ...b.production.env } });' "Değişikliğin özeti"
  ```
- Hatalı güncelleme: `npx eas-cli@latest update:rollback`.

## 6. Araç: bilinen sınırlar

- **iOS:** gün bitince ve seri bitince görünümü sistem kendisi değiştirir.
- **Android:** zaman çizelgesi yok. Araç 30 dakikada bir (sistemin izin verdiği en kısa aralık) yeniden çizilir; "Yeni soru hazır" gecikebilir. Pil tasarrufu bunu uzatabilir. Bu yüzden soru üstünde "bugün" değil tarih yazar.
- Uygulama hiç açılmadan eklenen araç Android'de "No layout found for TodayWidget", iOS'ta boş görünür; uygulama soruyu yükleyince düzelir. Bunu önleyen `initialLayout` ayarı SDK 58'in Metro sürümüyle derlemeyi bozuyor (`__d is not defined`), kullanılmadı.
- `expo-widgets` tam sürüme (58.0.33) sabit: 58.0.31'de Android'de dokunma bağlantısı yok; 58.0.34 ve sonrası `@expo/ui`'nin ikinci bir kopyasını getiriyor.

## 7. Sonraki sürümde

`release-check.mjs` içindeki `EXPECTED_VERSION`, `app.config.ts` ve `package.json` birlikte artırılır.

## Durum (25 Aralık 2026)
- **Android:** EAS aylık hakkı dolduğu için `.github/workflows/android-release.yml` ile derlendi. 2.3.0 (6) Play kitaplığında; Üretim'de ve Dahili test'te **taslak**. İzin denetimi temiz (AD_ID var; mikrofon, kesin konum, türlü ön plan servisi yok).
- **Dahili test:** 2.3.0 (6) 25 Ara 12:28'de açıldı. AD_ID hatasının kaynağı Alpha'daki 1.0 paketiydi; Alpha'ya 2.3.0 kondu ve 12:32'de incelemeye gönderildi (yönetilen yayınlama açık).
- **iOS:** 2.3.0 (8) sürüme bağlandı; metin, TR/EN görsel ve inceleme notu kayıtlı.
- **Play formları:** Veri güvenliği 12:21'de yayınlandı. Mağaza sayfası TR, en-US ve en-IN taslakta; "Yorum" adımındaki yapay zekâ öğe beyanı sahibini bekliyor (cevaplanmadan gönderilemez). Üretim 2.3.0 taslağında 3 dilde sürüm notu var.
- **13:25:** Telefon testi geçti (6 maddeden 5'i; "Geri al" görülemedi, bkz. `NEXT-RELEASE.md`). iOS 2.3.0 (8) App Review'a gönderildi, onaydan sonra kendiliğinden yayınlanır. App Privacy → Device ID güncellendi ve yayınlandı. Play mağaza görselleri "yapay zekâyla oluşturuldu" diye işaretlendi (15/15).
- **13:31:** Android üretim 2.3.0 ve üç dildeki mağaza sayfası (16 değişiklik) sahibinin onayıyla Google incelemesine gönderildi. Oturum açma bilgileri formu "kısıtlı bölüm yok" olarak kaldı (sahibinin kararı); ret gelirse ilk bakılacak yer burası.
- **Kalan (Android):** Onaydan sonra Play → Yayın özeti → **Yayınla** (yönetilen yayınlama açık).
