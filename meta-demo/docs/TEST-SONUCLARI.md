# Test sonuçları ve bilinen eksikler (16 Aralık 2026)

## Yapılan testler (otomatik, masaüstü Chrome'da mobil emülasyon)
| Test | Sonuç |
|---|---|
| Android UA (Instagram etiketli), 390×844: 1→2→cevap seç→3→mağaza→4 | Geçti; sonuç oranları seçime göre değişti (Huzur: %23/%32/%42/%19) |
| iPhone UA (Instagram etiketli), 375×667 | Geçti; düğme "APP STORE'DAN İNDİR", bağlantı `?ct=` ile |
| Play bağlantısı | `…id=com.sedomem.onequestion&referrer=utm_…` (UTM temizlenerek taşınıyor; `<script>` gibi girdi atıldı) |
| Mağaza açılmazsa geri bildirim | 2,6 sn sonra yönlendirme + "bağlantıyı kopyala" göründü |
| Tarayıcı geri tuşu | Önceki ekrana döndü |
| Yatay kaydırma | Yok |
| Konsol hatası | Yok |
| Olaylar | demo_open, screen_view, question_selected, results_view, store_click sıralı üretildi |

## Bilinen eksikler
- **Gerçek Instagram uygulama içi tarayıcısında (iOS WKWebView / Android WebView) denenmedi.** Yayından önce telefondan bir kez denenmeli.
- Google Fonts bu test ortamında yüklenemediği için yedek yazı tipiyle test edildi; gerçek yazı tipiyle görünüm biraz değişebilir.
- Gerçek Play/App Store açılışı (intent) test edilemedi.
- Gerçek uygulama ekran görüntüleri sağlanmadığı için demoda **uygulama arayüzü taklidi yok**; tasarım örnek ekranlar olarak sade tutuldu.
- Ekran okuyucu ve Lighthouse testi yapılmadı.
- Instant Experience kurulumu ve Play bağlantısının IE düğmesinde kabulü doğrulanmadı (bkz. META-KURULUM-REHBERI.md).
- Harita Natural Earth 110m verisiyle sadeleştirilmiştir; küçük ülkeler tam sınırlı değildir.
