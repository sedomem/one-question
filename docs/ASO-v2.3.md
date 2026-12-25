# One Question 2.3.0 – ASO ve web SEO planı

Tarih: 25 Aralık 2026. Mağazaya girilecek metinler: `store/listing/tr.md`, `store/listing/en.md`. Özelliklerin kaynağı: `docs/PLAN-v2.3.md`.

**Veri notu:** Arama hacmi verisine erişimimiz yok. Aşağıdaki ilgi ve rekabet sütunları tahmindir; uygulamaya uygunluğa ve web aramasında çıkan mağaza sonuçlarına bakılarak verildi. Hacim rakamı bu yüzden hiç yazılmadı.

## 1. Karar özeti

| Alan | TR | EN |
|---|---|---|
| Ad (iki mağaza) | One Question – Günün Sorusu (27) | One Question – Daily Question (29) |
| iOS alt başlık | Arkadaşın seni tanıyor mu? (26) | Friends guess your answer (25) |
| iOS anahtar kelimeler | soru,cevap,anket,ikilem,hangisini,seçerdin,tahmin,oylama,sohbet,çift,sevgili,günlük,fikir,widget (96) | poll,day,opinion,vote,would,rather,dilemma,couple,know,icebreaker,conversation,streak,widget,world (98) |
| Play kısa açıklama | Günün sorusunu tek dokunuşla cevapla. Arkadaşın ne dediğini tahmin edebilir mi? (79) | Answer the question of the day in one tap. Can your friends guess your pick? (76) |

1. **Ad değişmiyor.** "Günün sorusu" ve "daily question" en doğrudan niyetimiz ve ikisi de en güçlü alanda duruyor. Ad ile alt başlığı aynı anda değiştirmek etkiyi ölçülemez yapardı.
2. **Alt başlık "dünya" vaadinden "arkadaş" vaadine geçiyor.** Günde yaklaşık 6 cevap varken "dünya ne düşünüyor" beklentisi ilk açılışta boşa çıkar. Arkadaş tahmini tek kişiyle de çalışır.
3. **TR alt başlık "arkadaşını tanı" değil "seni tanıyor mu".** Özellikte tahmin eden arkadaş, bilinen kişi sensin. Tersi yanlış vaat olurdu.
4. **"Anket" yalnızca anahtar kelimede ve üçüncü ekran görüntüsünde.** Türkçede bu sözcük para kazandıran anketleri de çağırıyor (ör. Google Ödüllü Anketler haberleri). Yanlış beklentiyle gelen kullanıcı hemen siler.
5. **Fiyat sözcüğü yok.** İki mağaza metninde de "ücretsiz" ve "free" kullanılmadı.
6. **iOS ve Play açıklamaları ayrı.** iOS metninde başka platform adı ve AdMob geçmiyor.

## 2. Mağaza kuralları (kontrol edildi)

| Konu | Kural | Kaynak |
|---|---|---|
| Apple ad, alt başlık | 30 + 30 karakter | [A1] |
| Apple anahtar kelime | 100 karakter; virgülden sonra boşluk yok; tekrar, çoğul, dolgu sözcük, "app", kategori adı ve rakip adı yok | [A1][A2] |
| Apple arama sinyalleri | Ad, alt başlık, anahtar kelime, kategori; ayrıca indirme ve puan gibi davranışlar | [A2] |
| Apple tanıtım metni | 170 karakter, sürümsüz güncellenir, sıralamaya etkisi yok | [A1][A2] |
| Apple 2.3 | Fiyat, kanıtlanamayan iddia ve başka platform adı yok; ekran görüntüsü uygulamayı kullanımda göstermeli; önemli değişiklikler What's New'da yazılmalı | [A3] |
| Apple özel ürün sayfası | En fazla 70; kendi görselleri, tanıtım metni ve anahtar kelimeleri olabilir | [A4] |
| Apple uygulama içi etkinlik | Ad 30, kısa 50, uzun 120 karakter; her gün tekrarlanan görevler uygun değil | [A5] |
| Play ad, kısa, uzun | 30 / 80 / 4000 karakter | [G1][G2] |
| Play yasakları | Başlıkta emoji ve gereksiz büyük harf; sıralama, ödül, fiyat ve kampanya ifadesi; kelime listesi; imzasız kullanıcı yorumu | [G1][G2] |
| Play denemeleri | Aynı anda 1 varsayılan grafik ya da en çok 5 yerelleştirilmiş deneme; mevcut girişe karşı en fazla 2 varyant; 6 ayda kendiliğinden durur | [G3] |

- **100 karakter mi bayt mı?** Apple sayfası karakter diyor. Türkçe harfler 2 bayt olduğundan TR alanı 100 baytı da aşmayacak biçimde yazıldı; hangi yorum geçerli olursa olsun sığar.
- **Play'de arama:** Ayrı bir anahtar kelime alanı yok. Başlık ve açıklamaların aramada kullanıldığı yaygın sektör görüşü; ağırlıkları için resmî bir sayı bulamadık. Terimler bu yüzden doğal cümlelere yerleştirildi, tekrar edilmedi.
- **Uygulama içi etkinlik kullanmıyoruz.** Günün sorusu, Apple'ın uygun bulmadığı günlük tekrar tanımına giriyor. Süreli bir tema haftası olursa yeniden bakılır.

### Dil eşlemesi (cross-localisation)
- Apple tablosunda **Türkiye** mağazasının varsayılan dili English (U.K.), ek dili Turkish [A6].
- **ABD** için varsayılan English (U.S.); ek diller Arapça, Basitleştirilmiş ve Geleneksel Çince, Fransızca, Korece, Portekizce (Brezilya), Rusça, İspanyolca (Meksika) ve Vietnamca [A6].
- AppTweak, bu dillerin aramada da dizinlendiğini ve kelimelerin diller arasında birleşmediğini söylüyor [S1]. Türkiye için Fransızcayı da sayıyor; Apple tablosunda yok, o yüzden dikkate almadık.
- **Yapılacak:** App Store Connect'te English (U.K.) dilini ekle ve `en.md` alanlarını aynen gir. Türkiye'de ek İngilizce kelime alanı, İngiltere'de doğru sayfa sağlar. Hesapta şu an hangi dillerin açık olduğu bu çalışmada görülemedi.
- **Yapılmayacak:** Uygulamada olmayan dilleri (İspanyolca vb.) yalnız kelime alanı için açmak. Kullanıcıya yanlış vaat verir ve inceleme riski doğurur.

## 3. Anahtar kelime matrisi

İlgi ve rekabet: Y yüksek, O orta, D düşük. Hepsi tahmin.

### Türkçe
| Terim | Niyet | İlgi | Rekabet | Kullanıldığı yer |
|---|---|---|---|---|
| günün sorusu | Her gün bir soru görmek; bilgi yarışması arayan da var | Y | D-O | Ad, Play kısa ve uzun, görsel 1 |
| günlük soru | Aynı niyet | Y | D | iOS kelime (günlük, soru) |
| arkadaşın seni ne kadar tanıyor / beni ne kadar tanıyorsun | Arkadaşa test göndermek | Y | O | iOS alt başlık, Play uzun başlığı, görsel 2 |
| arkadaşını tanı | Tanışma ve arkadaş testi | O | O | Yakın biçimlerle; birebir kullanılmadı (karar 3) |
| tahmin | Tahmin oyunu; maç tahmini de karışır | O | Y | iOS kelime, Play kısa ve uzun |
| ikilem | Zor seçim soruları | O | D-O | iOS kelime |
| hangisini seçerdin | İki seçenekli oyun | O | O | iOS kelime |
| anket, oylama | Fikir sorma; para kazandıran anket de karışır | O | Y | iOS kelime, görsel 3 (anket) |
| soru cevap | Çoğunlukla bilgi yarışması | D-O | Y | iOS kelime (iki kısa kelime, "günlük soru" için de gerekli) |
| sohbet soruları | Konuşma başlatmak | O | D-O | iOS kelime (sohbet), Play uzun |
| çift soruları, sevgili | Çiftlere soru | O | O-Y | iOS kelime, Play uzun (sevgiline) |
| fikir | Genel | D-O | O | iOS kelime |
| widget | Ana ekran aracı arayan | D-O | Y | iOS kelime; metinde "ana ekran aracı" |

### İngilizce
| Terim | Niyet | İlgi | Rekabet | Kullanıldığı yer |
|---|---|---|---|---|
| daily question | Günlük soru; genel kültür ve çift uygulamaları da var | Y | O-Y | Ad, görsel 1 |
| question of the day | Aynı niyet | Y | O | iOS kelime (day), Play kısa, iOS açıklama |
| how well do you know me | Arkadaş testi | Y | O-Y | Alt başlık (friends), kelime (know), görsel 2 |
| friends guess | Tahmin oyunu | O | O | Alt başlık, Play kısa |
| daily poll, opinion, vote | Fikir ve oy | Y | O-Y | iOS kelime, görsel 3 |
| would you rather, dilemma | Seçim oyunu | O | Y | iOS kelime |
| couple questions | Çiftlere günlük soru | O | Y | iOS kelime (couple), Play uzun (partner) |
| icebreaker, conversation starter | Sohbet açma | O | O | iOS kelime, Play uzun |
| streak, widget | Alışkanlık ve araç | D-O | O-Y | iOS kelime, görsel 5 |
| world | Dünya sonuçları | O | Y | iOS kelime |

### Bilerek dışarıda bırakılanlar
- Rakip uygulama adları ve markalar.
- "test", "quiz", "bilgi yarışması": uygulamada puanlı test yok.
- "kişilik testi", "personality test": kişi kartı eğlence amaçlı, böyle bir iddia taşımıyor.
- "para kazan", "ödüllü anket": böyle bir özellik yok.
- "harita, şehir, yaş, cinsiyet, istatistik": önceki listede vardı. Az oyla eşikler (5 kişi) çoğu gün dolmaz; arama niyeti de zayıf.
- "sosyal", "social": iOS kategori adında zaten var.

## 4. Rakip görünümü

Mağaza sayfaları arama aracındaki kopyalardan okundu; bazıları kasım tarihli, puan sayıları değişmiş olabilir.

| Uygulama | Konum | Bizim için anlamı |
|---|---|---|
| [QOTD: Question of the Day](https://apps.apple.com/app/qotd-question-of-the-day/id6472935809) | Alt başlık paylaşma ve bağ kurma üzerine; herkese günde bir sohbet sorusu; 14 puan, ortalama 1,5 | En yakın örnek; niş yerleşik bir güce sahip görünmüyor |
| [The Daily Question](https://apps.apple.com/app/id6739447441) | Alt başlık bilgi yarışması; Trivia kategorisi | "Daily question" aramasında trivia karışması var; "guess your answer" bizi ayırıyor |
| [How Well Do You Know Me?](https://apps.apple.com/us/app/-/id6747140615) | Arkadaş ve çift testi; paylaşılabilir sonuç; 16 puan, ortalama 4,7 | Niyet doğrulandı; farkımız her gün yeni soru ve uygulamasız tahmin |
| [Tercihin Ne?](https://apps.apple.com/us/app/id1195839973) | Türkçe iki seçenekli oyun; çoğunluk ya da azınlık gösteriyor | Bizde "hangisini seçerdin" ikincil terim |
| [Cuspart: Soru Cevap](https://apps.apple.com/us/app/-/id1479200701) | Genel kültür yarışması | "Soru cevap" aramasının trivia ağırlıklı olduğuna işaret |
| [YouPOLL](https://apps.apple.com/tr/app/youpoll/id775831065?l=tr) | Anket oluşturma; bazılarında para ödülü | "Anket" sözcüğünün bizden farklı beklentisi |

İngilizce çift soruları alanı kalabalık: tek aramada ondan fazla benzer adlı uygulama çıktı (ör. [Questions for Couples](https://apps.apple.com/us/app/id1517550155), [Twine](https://apps.apple.com/app/id6760111802)). Ana konumu buraya kurmuyoruz. Puan sayıları ABD mağaza sayfalarına aittir, Türkiye'yi temsil etmeyebilir.

## 5. Ekran görüntüleri: 6 ekran, bu sırayla

İlk üçü arama sonucunda görünebildiği için [A1] en güçlü üç söz başta.

| # | Ekran | TR başlık | EN başlık | Desteklediği arama |
|---|---|---|---|---|
| 1 | Bugün: soru ve seçenekler, bir seçenek basılı | Günün sorusunu tek dokunuşla cevapla | Answer the daily question in one tap | günün sorusu / daily question |
| 2 | Arkadaş tahmini: kart ve telefonda açılmış tahmin sayfası | Arkadaşın seni ne kadar tanıyor? | How well do your friends know you? | arkadaş testi / how well do you know me |
| 3 | Sonuç anı: kişi noktaları, "6 kişi cevapladı, 4'ü seninle aynı" | Anketi cevapla, sonucu hemen gör | Answer the poll, see the results | anket / daily poll |
| 4 | Kişi kartı | 7 cevapta kişi kartın hazır | Get your persona card after 7 answers | persona; zayıf arama, dönüşüm için |
| 5 | Ana ekran aracı ve seri | Günlük serin ana ekranında | Your streak on your home screen | günlük seri, widget / streak widget |
| 6 | Karşılama ekranı: kayıt istemeden bugünün sorusuna geçiş | Kayıt olmadan başla, konum isteğe bağlı | Start without an account, location optional | Arama yok; güven için |

Kurallar:
- Görüntüler gerçek 2.3.0 yapısından alınır. Örnek veri 5-10 kişi aralığında kalır; büyük sayı, dolu dünya haritası ve sahte yorum konmaz.
- Üçüncü ekranda yüzde görünmez: 20 oyun altında uygulama yüzde göstermiyor.
- iOS setinde Android çubuğu, Play düğmesi veya Android widget'ı görünmez. İkinci ekrandaki tahmin sayfasında mağaza düğmeleri kadraja girmez.
- Başlık üstte, en fazla iki satır, yüksek kontrast, TR ve EN ayrı set. Mevcut `make.py` düzeni kullanılabilir; metin ve sıra değişir.
- Appfigures, başlık yazılarının iOS sıralamasına etki ettiğini öne sürüyor ama gözleme dayanıyor ve Apple'ın teyidi yok [S2]. Başlıklar önce insan için yazıldı.
- NEXT-RELEASE notundaki "dünya haritası ilk sırada" önerisi bırakıldı: günde yaklaşık 6 cevapla harita boş görünür.

## 6. Ölçüm planı

**Başlangıç kaydı (yayından önceki gün):** iki mağazada son 28 günün gösterimi, sayfa ziyareti, indirmesi ve kaynak dağılımı; her TR ve EN terimi için elle arama sırası (aynı cihaz, aynı mağaza). Bu tablo bir kez doldurulur, sonra haftada bir yenilenir.

**App Store Connect > Analytics**
- Kaynak: App Store Search, Browse, Web Referrer.
- Gösterim → sayfa → ilk indirme oranları; Türkiye ayrı.
- Kampanya bağlantısı: `ct=friend_page` ve `ct=share_page`. `pt` değeri App Store Connect'te üretilen bağlantıdan alınır.

**Play Console**
- Mağaza girişi dönüşümü; Türkiye ve arama ayrı.
- `utm_source=friend` ve `utm_source=share` edinim raporu (bağlantılar bunu zaten taşıyor).

**Uygulama hunisi (kimliksiz, plan §3):** `first_open → option_tap → answer_guest → friend_link_created → friend_guess`, ve D1.

**Play denemeleri:** Hazır olan sıra aşağıda, ama hemen başlatma.
1. TR ilk görsel: "tek dokunuş" ile "arkadaş tahmini".
2. TR kısa açıklama: günün sorusu önce, arkadaş önce.
3. Simge.

Her seferinde tek öğe test edilir. Dönüşüm %25 varsayılırsa, %80 güçle 5 puanlık farkı görmek için varyant başına yaklaşık 1.250, 10 puan için yaklaşık 330 ziyaretçi gerekir. Bu trafik olmadan deneme "daha fazla veri gerekli" ile biter. O güne kadar tek değişiklik yap, önce ve sonra karşılaştır, sonucu kesin sayma. App Store ürün sayfası denemesi için de aynı eşik geçerli.

## 7. Dört hafta sonra ne değişir

İlk 4 hafta ad, alt başlık ve kelime alanına dokunma. Sonra:

| Gözlem | Yapılacak |
|---|---|
| Bir kelimede ilk 50'de değiliz ya da ilgisiz | Yerine sıradaki adayı koy. TR: `karar`, `eğlence`, `tanışma`. EN: `choice`, `friendship`, `talk` |
| Gösterim var, sayfa ziyareti düşük | İlk görseli ikinci görselle değiştir; simgeye bak |
| Ziyaret var, indirme düşük | Kısa açıklama ve ilk üç görsel |
| İndirme var, `option_tap` düşük | Mağaza değil ilk açılış sorunu; metne dokunma |
| Arkadaş sayfasından gelen indirme aramadan fazla | Arkadaş tahmini için özel ürün sayfası (iOS) ve özel mağaza girişi (Play) |
| Anketten gelenler hemen siliyor | `anket` ve `oylama` çıkar |
| Günlük cevap sayısı düzenli 50 üstü | Harita ve ülke karşılaştırma görselini 4. sıraya dene |

Tek turda en fazla 3-4 kelime değiştir. Tanıtım metni istenen gün güncellenebilir. Kelime hacmi için Apple Search Ads'teki popülerlik göstergesi açılınca bu matrisin tahmin sütunları gerçek veriyle değiştirilmeli.

## 8. Web SEO: paylaşım (`/s/:day`) ve arkadaş (`/t/:code`) sayfaları

**Öncelik 1**
1. **Kendi alan adı.** Marka araması ve paylaşılan bağlantıya güven için tek ve kısa bir alan adı gerekir; workers.dev alt alan adı ikisini de zayıflatır. (Daha önceki workers.dev erişim sorunu tek bir şirket hattından kaynaklıydı, commit 862cbda; gerekçe o değil.) Şu an `/` yönetim paneli; yeni alan adının kökünde kısa bir TR/EN tanıtım sayfası olmalı, panel orada açılmamalı.
2. **`/t/:code` hep `noindex`.** robots.txt ile engelleme; engellenen sayfanın `noindex` etiketi okunamaz. WhatsApp önizlemesi için `og:` etiketleri açık kalmalı.
3. **`/t/` önizleme metni.** TR başlık: "Arkadaşın bu soruya ne dedi?" TR açıklama: "Tahmin et, sonra kendi cevabını ver." EN: "What did your friend say?" / "Take a guess, then give your own answer." Gönderenin seçimi başlıkta, görselde ve HTML'de hiç geçmez.

**Öncelik 2**
4. **`/s/:day` başlığı soruya özel olsun:** `{soru} | One Question`. Bugün tüm günler aynı `<title>` ile çıkıyor.
5. **Açıklama** soruyu tekrar etmesin: "Günün sorusunu cevapla, sonra diğerlerinin ne dediğini gör."
6. **Dil:** `hreflang` tr, en ve x-default; her dil kendi `canonical` adresini gösterir (canonical hazır).
7. **Dizine alma:** Sayfalarda yalnız soru metni var, içerik ince. Varsayılan `noindex,follow` olsun. Geçmiş günlerden 20 ve üzeri oyu olan, sonuç özeti eklenen sayfalar açılır ve yalnız onlar sitemap'e girer. Bugünün sonucu asla yazılmaz.
8. **Akıllı başlık (iOS Safari):** `<meta name="apple-itunes-app" content="app-id=6845492384">`.
9. **Tanıtım sayfası:** `MobileApplication` yapısal verisi. Yeterli gerçek puan yokken `aggregateRating` eklenmez.
10. **Search Console** alan adı doğrulaması ve sitemap.

Tanıtım sayfası için başlık önerisi: "One Question: günün sorusunu cevapla" ve "One Question: answer the question of the day". Uzun kuyruk ("sohbet soruları", "arkadaşına sorulacak sorular") için arşivden seçilmiş soru listesi tek sayfada toplanabilir; otomatik çok sayıda sayfa üretilmez.

## 9. Yayın öncesi kontrol

- [ ] iOS için **iOS description**, Play için **Play full description** kullanıldı.
- [ ] English (U.K.) dili eklendi.
- [ ] `store/compliance/*` 2.3.0'a göre güncellendi. Bu dalda hâlâ 2.1 davranışı yazıyor: misafir seçimi cihazda kalıyor, konum cevaplarken isteniyor, bildirim girişten hemen sonra isteniyor. Yeni metin bu üç noktada planla uyumlu, eski notlarla değil.
- [ ] App Review notlarında 2.3.0 özellikleri tek tek yazıldı; genel ifade reddedilebilir [A3].
- [ ] Bir özellik son yapıdan çıkarsa (ör. araç) metin, What's New, kelime alanındaki `widget` ve görsel 5 birlikte düzeltildi.
- [ ] Anonim giriş Firebase'de açık. Kapalıysa uygulama girişe düşer ve "kayıt olmadan" sözü yanlış olur.

## Kaynaklar

- [A1] [Apple: Product page](https://developer.apple.com/app-store/product-page/)
- [A2] [Apple: Search](https://developer.apple.com/app-store/search/)
- [A3] [Apple: App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [A4] [Apple: Custom product pages](https://developer.apple.com/app-store/custom-product-pages/)
- [A5] [Apple: In-app events](https://developer.apple.com/app-store/in-app-events/)
- [A6] [Apple: App Store localizations](https://developer.apple.com/help/app-store-connect/reference/app-store-localizations/)
- [G1] [Google Play: Metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842?hl=en)
- [G2] [Google Play: Store listing best practices](https://support.google.com/googleplay/android-developer/answer/13393723?hl=en)
- [G3] [Google Play: A/B tests](https://support.google.com/googleplay/android-developer/answer/12053285?hl=en)
- [S1] [AppTweak: Cross-localization](https://www.apptweak.com/en/aso-blog/how-to-benefit-from-cross-localization-on-the-app-store)
- [S2] [Appfigures: 2025 algorithm update](https://appfigures.com/resources/guides/app-store-algorithm-update-2025)

Kaynaksız teknik öneriler (robots ve noindex ilişkisi, hreflang, akıllı başlık, kampanya parametreleri) genel uzman bilgisidir; bu çalışmada ayrıca doğrulanmadı.
