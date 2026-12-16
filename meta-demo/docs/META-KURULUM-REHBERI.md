# Meta Ads kurulum rehberi – One Question demo

> Doğrulama notu: Aşağıdaki Meta bilgileri 16 Aralık 2026'da Meta geliştirici dokümanlarından ve üçüncü taraf kılavuzlardan okundu. Ads Manager arayüzü ve hedef listeleri sık değişir; **yayına almadan önce Ads Manager'da kendi hesabında doğrula.** Doğrulanamayan yerler "DOĞRULANMADI" diye işaretli.

## 1. Önce fark: "özel web demo" ≠ "Meta Instant Experience"

| | Özel mobil web demo (bu klasör) | Meta Instant Experience (IE) |
|---|---|---|
| Nerede çalışır | Kendi barındırdığın web sayfası; reklam tıklanınca Instagram'ın uygulama içi tarayıcısında açılır | Meta'nın kendi tam ekran formatı, Meta sunucularında |
| Nasıl yapılır | HTML/CSS/JS | Ads Manager'daki bileşenlerle: Header, Photo, Video, Carousel, Text, Button, Footer (Meta dokümanı) |
| Özel kod / etkileşim | Evet: cevap seçme, sonuç değişimi, olay ölçümü | **Hayır.** Dokümanda özel HTML/JS yok; yalnızca hazır bileşenler |
| Bu projedeki rolü | Asıl interaktif deneyim | Sadece statik tanıtım katmanı olabilir |

Sonuç: İstediğin "cevap seç → sonuç değişsin" deneyimi **Instant Experience ile yapılamaz**; web demo olarak yapılır. Web demoya reklamdan nasıl gidileceği aşağıda.

## 2. Üç uygulanabilir yol

**Yol A – Trafik kampanyası → web demo (önerilen ilk test)**
- Hedef: *Traffic (Trafik)*, hedef konum *Web sitesi*, URL = yayınlanmış demo adresi (+ `?utm_*`).
- Reklam görseli: 9:16 Story/Reels görseli veya videosu; tıklayınca demo Instagram içinde açılır.
- Artı: tam interaktif demo, ölçüm bizde. Eksi: Meta kurulumu optimize etmez (tıklama için optimize eder).

**Yol B – App promotion (Uygulama tanıtımı) → doğrudan mağaza**
- Meta, tıklamayı Google Play'e götürür; Play'e URL girmen gerekmez, uygulama Meta geliştirici uygulaman üzerinden eşleşir. Kurulum optimizasyonu için Meta'nın uygulama olay ölçümü (SDK/olay) gerekir; One Question uygulamasında bu **şu an kurulu değil** (bkz. TAKIP-YAPISI.md).
- Burada IE/demo adımı yoktur; amaç doğrudan indirme.

**Yol C – Reklam + statik Instant Experience**
- Ads Manager → reklam düzeyinde "Instant Experience ekle" → *Özel*. Dört ekranı Header + Photo + Text + Button bileşenleriyle statik kurarsın (tasarımı `docs/` içindeki metinlerle yapabilirsin).
- Instagram'da IE yalnızca **Instagram Feed ve Instagram Stories**'te çalışır; Stories seçersen tek yerleşim olmalı; **Facebook Stories desteklenmez** (Meta dokümanı). IE'de Instagram düğmeleri **App Store'a ve başka bir IE'ye bağlanamaz** (Meta dokümanı). Google Play bağlantısına izin verilip verilmediği **DOĞRULANMADI**; düğmeyi Ads Manager önizlemesinde dene, olmazsa düğmeyi web demoya yönlendir.
- IE görselleri 1080×1920 önerilir, en fazla 20 görsel; her IE'de en az bir düğme olmalı; başlık/alt yazı ≈125, metin bloğu ≈500 karakter (üçüncü taraf özet, DOĞRULANMADI).
- Hangi kampanya hedeflerinin IE desteklediği kaynaklara göre değişiyor (Trafik, Dönüşüm, Bilinirlik, Erişim hepsinde geçiyor; "App installs" bazılarında var). **Ads Manager'da hedefi seçince "Instant Experience ekle" kutusu çıkıyor mu, kendin gör.**

## 3. Önerilen test planı
1. 1 kampanya, Yol A (Trafik → demo), günlük bütçe küçük, 3 reklam (3 başlık).
2. Aynı anda Google Ads tarafı ayrı kalsın (karışmasın).
3. 3–5 gün sonra: tıklama maliyeti, demo → soru seçimi → mağaza tıklaması oranları (demo olaylarından).
4. Sonuç iyiyse Yol B için uygulamaya Meta/Play ölçümünü ekle (sonraki sürüm).

## 4. Ads Manager adımları (Yol A)
1. Ads Manager → **Oluştur** → hedef **Trafik**.
2. Reklam seti: hedef konum **Web sitesi**; kitle: Türkiye, 18+, Android öncelikli (demo iOS'ta App Store'a yönlendirir); yerleşim: *Manuel* → **Instagram Stories** ve **Instagram Reels** (ve istersen Feed). 
3. Reklam: Instagram hesabı `onequestion.app`; format tek görsel/video 9:16; CTA düğmesi **Daha fazla bilgi** (veya **Şimdi oyna/Keşfet** gibi listede olan en uygun); **Web sitesi URL'si**: `https://<demo-adresin>/?utm_source=meta&utm_medium=paid_social&utm_campaign=ig_demo&utm_content=<reklam-adı>`.
4. Metinleri `REKLAM-METINLERI.md`'den gir.
5. Önizleme: telefonda Instagram Story ve Reels önizlemesini aç; metnin güvenli alan dışına taşmadığına bak.

## 5. Görsel ölçüler
- Story / Reels: **9:16**, en az **1080×1920**; Meta Ads Guide'da bazı yerlerde 1440×2560 önerilir; üst ve alt kısımda arayüz bindirmesi olduğu için önemli metni ortaya koy (Meta'nın Stories+Reels güvenli alanı 2026'da birleştirildi; kesin piksel değerlerini Ads Manager önizlemesinden doğrula).
- Feed: 4:5 (1080×1350) önerilir.
- Kart tasarımların (paylaşım kartları) 9:16 ve 3:4 çıktıları reklam görseli olarak da kullanılabilir; ancak bu veriler gerçek sonuçsa "örnek" ibaresi gerekmez, gerçek değilse mutlaka belirt.

## 6. Dürüstlük/uyum
- Demo sonuçları örnek veridir; ekranda belirtilir. Reklam metninde "dünya böyle düşünüyor" gibi gerçek veri izlenimi verme; gerçek veri kartları (admin panelden) ayrı reklamda kullanılabilir.
- Meta Pixel eklemeden önce çerez/izin metni (KVKK) şart. Bu demo varsayılan olarak hiçbir Meta/Google kodu yüklemez.
