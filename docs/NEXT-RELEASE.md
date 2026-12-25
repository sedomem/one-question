# Sonraki sürüm notları (2.3.1 / 2.4)

Bir sonraki mağaza sürümünde yapılacak işler. Her madde yayına çıktığında işaretlenir.

## 2.3.0 telefon testinden gelenler (sahibi 25 Aralık 2026'da "sonraki sürümde yapalım" dedi)
- [ ] **Aynı telefondan ikinci oy:** Üye cevaplayıp çıkış yapınca misafir olarak tekrar cevap verebiliyor (geçici 2 oy; hesaba aynı oturumdan girilince `/v1/guest/merge` fazla oyu siler, girilmezse kalır).
  Çözüm: cihazda `AsyncStorage` ile günün tarihi + seçenek saklanır; çıkış bunu silmez. Aynı gün misafir ekranı seçenekleri değil sonucu gösterir. "Misafir verilerimi sil" ve hesap silme bu kaydı da temizler, çünkü o oy sayımdan düşer. İkinci bir üye aynı telefonda cevap verebilmeli.
  Kapatılmayan: silip yeniden kurma / veri temizleme (IP başına günde 50 sınırı var, `GUEST_IP_LIMIT`). Cihaz kimliği toplanmayacak.
  Dosyalar: `mobile/src/app/(tabs)/index.tsx`, `mobile/src/auth/AuthProvider.tsx`, `mobile/src/hooks/useDeleteAccount.ts`.
- [ ] **"Geri al" süresi 2,5 sn → 4 sn:** Sahibi testte şeridi göremedi. `mobile/src/hooks/useDelayedSend.ts` → `UNDO_MS`. Şeridin görünürlüğü de telefonda yeniden denenmeli; sonuç, süre dolunca gönderildiği için o kadar geç açılır.

## Yapılacak
- [ ] **iPhone ana ekran aracı:** 2.3.0 `WIDGET_IOS=0` ile çıktı. App Group, yeni App ID ve profil için `RELEASE-2.3.0.md` bölüm 1 (Apple girişini sahibi yapar).
- [ ] **`*/15` cron tüm bildirim anahtarlarını okuyor:** ~500 anahtara ya da ilk kampanyaya kadar düzeltilmeli.
- [ ] **ASO:** App Preview videosu (uygulama içi ekran kaydı), isteğe bağlı header görseli, Apple Search Ads Basic ile anahtar kelime verisi.
- [ ] **App Store, Çin:** 31 Ocak 2027'ye kadar güvenlik değerlendirmesi ve AIGC beyanı gerekiyor; ya da Çin satış bölgelerinden çıkarılmalı (sahibi karar verecek).
- [ ] **Expo ücretsiz plan:** Aylık derleme hakkı bitince Android `.github/workflows/android-release.yml` ile derlenir (`mobile/.eas/triggers/android-github` değiştirilip main'e gönderilir).

## 2.3.0 ile kapananlar
- [x] Günün Sözü görselinden workers.dev linki kaldırıldı
- [x] OTA güncelleme (expo-updates)
- [x] Play test kanallarındaki 1.0 ve 2.0.0 paketleri 2.3.0 ile değiştirildi (AD_ID uyarısı)
- [x] ASO metinleri ve yeni ekran görüntüleri
- [x] AdMob AB/İngiltere/İsviçre rıza mesajı
- [x] Aynı günün ham istatistikleri herkese kapalı

## Yayın öncesi
- `npm run release-check` (mobile/) geçmeli. EAS production build'de bu kontrol kendiliğinden çalışır.
- `docs/RELEASE-ADS-CHECKLIST.md` B ve C bölümleri elle kontrol edilmeli.
