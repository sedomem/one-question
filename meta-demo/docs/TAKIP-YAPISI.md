# Ölçüm ve dönüşüm takibi

## Demoda ölçülen olaylar (anonim; çerez, kimlik, kişisel veri yok)
| İstenen olay | Olay adı | Ek bilgi |
|---|---|---|
| Demo açıldı | `oq_demo_open` | platform (android/ios/desktop) |
| İlk ekrana ulaşıldı | `oq_screen_view` | screen=intro |
| Soru seçildi | `oq_question_selected` | option (aile/özgürlük/başarı/huzur) |
| Sonuç ekranı görüntülendi | `oq_results_view` (+ `oq_screen_view` screen=results) | option |
| Mağaza düğmesine tıklandı | `oq_store_click` | store (google_play/app_store), from |

Olaylar `window.dataLayer`'a yazılır. İsteğe bağlı: `assets/config.js` → `eventEndpoint` verirsen `sendBeacon` ile oraya gider; `fbq` tanımlıysa özel olay olarak Meta Pixel'e de gider. **Hiçbir Pixel/analitik kodu varsayılan olarak yüklenmez.** Pixel veya GA eklemeden önce KVKK aydınlatma/izin ekranı gerekir.

Lüzumlu ölçüt: Tıklama → demo_open oranı (sayfa yükleme kaybı), demo_open → question_selected, results_view → store_click.

## Kampanya etiketi Google Play'e nasıl gider
Reklam URL'sindeki `utm_source/medium/campaign/content/term` değerleri Play bağlantısında `&referrer=utm_...` olarak taşınır (Play Install Referrer). Yoksa varsayılan `meta / paid_social / ig_demo` kullanılır. iOS'ta App Store bağlantısına `?ct=<campaign>` eklenir.

## Neden reklam tıklaması indirmeyi ve ilk cevabı ölçmez
- Demo yalnızca **mağaza düğmesine tıklamayı** görür. Kullanıcının mağazada gerçekten indirmesi ve uygulamayı açıp ilk cevabı vermesi demo sayfasının dışındadır.
- Bunun ölçümü için **uygulamada** şunlar gerekir:
  1. **Google Play Install Referrer API** ile ilk açılışta referrer'ı okuyup (örn. `utm_campaign`) `first_open` olayına eklemek. One Question Expo/React Native olduğu için bunun yerel bir kütüphane ve **yeni bir uygulama sürümü** gerektirir (sonraki sürüm backlog'una eklenmeli).
  2. Uygulamada `first_answer` olayını göndermek (Firebase Analytics zaten varsa onunla; yoksa Worker'a anonim bir olay).
  3. Meta tarafında kurulum optimizasyonu istiyorsan Meta'nın uygulama olay ölçümü (SDK ya da bir MMP) ve Meta geliştirici uygulaman gerekir; bu yapılmadan Meta kurulumları optimize/atfedemez.
  4. iOS için ATT/SKAdNetwork kısıtları geçerli; atıf sınırlıdır.
- Bu yüzden ilk testte başarı ölçütü: reklam tıklaması maliyeti, demo etkileşim oranı ve mağaza tıklaması maliyeti; gerçek indirme için Play Console'daki "mağaza listesi edinimi" ve Meta raporu birlikte yorumlanır.
