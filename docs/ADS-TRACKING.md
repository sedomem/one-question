# Reklam ölçümü (Google Ads / Meta) — One Question

## Mevcut durum
- Mobilde **analitik SDK'sı yok** (yalnızca Firebase JS: auth + firestore). `first_open` / `answer_submitted` gibi olaylar şu an **gönderilmiyor**.
- Android manifestinde `AD_ID` izni var, AdMob (UMP/ATT) bağlı.
- Worker paylaşım sayfası (`/s/:day`) Play bağlantısına install referrer ekler.

## Play bağlantısı ve UTM
`https://<worker>/s/<gün>?utm_source=instagram&utm_medium=reels&utm_campaign=launch_tr&utm_content=v1`
- Yalnızca `[a-z0-9_-]`, en fazla 40 karakter kabul edilir; diğer karakterler silinir.
- Play bağlantısına `&referrer=utm_source%3D…%26utm_medium%3D…` olarak eklenir. Varsayılan `utm_source=share`.
- Kod: `worker/src/lib/share.ts` → `buildPlayUrl`, `cleanUtm`.
- Reklam kreatifinde (Instagram bio/Story, YouTube açıklaması) mümkünse bu sayfayı veya doğrudan Play bağlantısını `&referrer=` ile kullan.

## Dönüşümler
| Dönüşüm | Kaynak | Ek SDK gerekir mi |
|---|---|---|
| Uygulama yükleme (Android) | Google Ads uygulama kampanyası + Play Console'da Google Ads hesabı bağlantısı (Play, yüklemeyi kendisi ölçer) | Hayır |
| İlk cevap (`answer_submitted`) | Firebase/GA4 olayı → Google Ads'e içe aktar | **Evet** (`@react-native-firebase/analytics` veya benzeri; native modül, yeni build) |

Öneri: ilk 14 günde yalnızca **yükleme** ile optimizasyon; ilk cevap için SDK sonraki sürüme (v2.2) planlanır.

## Analitik SDK eklenirse (v2.2 notları)
- Olaylar: `first_open` (otomatik), `answer_submitted` {`day`, `lang`}; kullanıcı kimliği, cevap metni, konum **gönderilmez**.
- Gizlilik: `store/legal/privacy.html` ve Play Data safety güncellenmeli (aşağıdaki liste); iOS `PrivacyInfo` (app.config.ts) içinde `ProductInteraction`/`AdvertisingData` zaten var, analitik amacı (`an`) mevcut.

## Gizlilik / Data safety için gereken değişiklik listesi (UYGULANMADI)
1. Gizlilik politikası §Reklam verisi: "AdMob" yanında "reklam kampanyası dönüşüm ölçümü (Google Ads, Google Play install referrer)" ifadesi (TR+EN).
2. Gizlilik politikası: Play install referrer (UTM: kaynak/kampanya adı) toplanır, kişiyi tanımlamaz, kampanya performansı için kullanılır.
3. Play Data safety: "Cihaz veya diğer kimlikler" (reklam kimliği) zaten beyanlı; amaç olarak **Reklam veya pazarlama** + **Analitik** işaretli olmalı (şu an Analytics+App functionality). Analitik SDK eklenirse "Uygulama etkileşimi" → Analitik.
4. Yalnızca Google Ads yükleme ölçümü kullanılıyorsa (SDK yok) Data safety'de yeni veri türü gerekmez; politika metni yine de güncellenmeli.
5. 13 yaş altı hedeflenmez; Google Ads hedeflemesinde yaş ≥ 18 (veya platformun izin verdiği en düşük) seçilmeli.

## Test
1. `cd worker && npm test` (UTM temizleme + referrer testi).
2. Dağıtım sonrası: `curl -s "https://<worker>/s/<gün>?utm_source=test&utm_medium=cpc" | grep -o 'referrer=[^"]*'`
3. Play'de bağlantıyı aç → Play Console > İstatistikler > Edinme raporunda "UTM" kaynakları görünür (24-48 saat gecikmeli).
4. Google Ads: Araçlar > Dönüşümler > "Google Play" kaynağından yükleme dönüşümünü ekle; Play Console > Ayarlar > Bağlı hizmetler'de Google Ads hesabını bağla (**owner**).
