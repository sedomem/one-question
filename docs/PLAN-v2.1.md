# One Question v2.1 – Uygulama Planı (YALNIZCA PLAN, uygulama yok)

Sürüm: 2.1.0 (EAS remote versioning ile build numarası otomatik). Sunucu tarafı büyük ölçüde hazır (bkz. ROADMAP-v2.1.md).

## Faz A – "Discover the World" keşif merkezi (en yüksek değer)
Yeni ekran (TR: "Dünyayı Keşfet"; başlık İngilizce marka adıyla "Discover the World"), Dünya sekmesinden ve sonuç ekranından açılır. Bölümler:
1. Dünyanın bugünkü cevapları (seçenek dağılımı, toplam oy)
2. Dünya ortalaması ve benim cevabım (kendi seçimim, dünyada/ülkemde yüzdesi)
3. En farklı düşünen ülkeler (dünya ortalamasından sapması en büyük 3–5 ülke, n≥5)
4. Ülke karşılaştırması: iki ülke kullanıcı tarafından SEÇİLİR (aramalı liste; yalnız o gün ≥5 cevabı olan ülkeler seçilebilir; ikinci taraf "Dünya" da olabilir). Varsayılan: kullanıcının ülkesi ↔ en çok cevaplı başka ülke. Örnek Türkiye–Almanya sadece örnektir.
5. Şehir karşılaştırması (şehrim ↔ dünya veya seçilen başka şehir, n≥5)
6. Yaş grupları arası fark (gruplar yan yana çubuk, en büyük fark puanı)
- SUNUCU: tek çağrılık `GET /v1/discover?questionId=` (dünya + en farklı ülkeler + yaş grupları + şehir özeti); mevcut `/v1/compare` ikili seçimler için kalır. Gizlilik eşiği ve "önce cevapla" kuralı aynı.
- Referans görseldeki gibi donut/çubuk demografi düzeni yalnızca yapı ilhamı; görsel dil One Question'a ait.
- Eski "Keşfet" maddesi (aşağıdaki karşılaştırma) bu ekrana taşındı.
- Sonuç ekranına (`components/Results.tsx`) "Keşfet" bölümü: Ülke–ülke, Yaş grupları, Şehrim–dünya, "Cevabım en çok nerede popüler".
- API: `/v1/compare`, `/v1/compare/popular` (hazır). Yeni dosyalar: `components/Compare.tsx`, `hooks/data.ts` içine 2 fetch.
- Boş/az veri (422 NOT_ENOUGH_DATA) için nazik "henüz yeterli cevap yok" durumu.

## Faz B – Paylaşım kartı (büyüme)
- `ShareCard.tsx` 3 şablon: Benim cevabım / Dünyanın cevabı / Ülkeler arası fark (Faz A verisi).
- Kartta logo + soru + sonuç + `…/s/{gün}` bağlantısı (hazır paylaşım sayfası, Play referrer'lı).
- Paylaşım metnine bağlantı eklenir; paylaşım sayısı için `Sharing` sonrası sunucuya hafif sayaç (opsiyonel).

## Faz C – Seri ve rapor (elde tutma)
- Profil: "Haftalık özet" kartı (bu hafta x/7, seri), cevap geçmişi + eğilim (seçimlerin zamanla dağılımı), "geçmiş cevabım bugünkü dünya sonucuyla".
- Kategori ilgisi: cevap geçmişinden kategori sayıları (istemci hesaplar; kendi cevapları Firestore kurallarıyla okunabilir).
- Liderlik: "Ayın en istikrarlıları" sekmesi (`leaderboards/monthly` hazır) + günlük/genel etiketleri.

## Faz D – Kayıt/konum sürtünmesi
- Misafir bir seçeneğe dokununca seçim hafızada tutulup kayıt/giriş ekranına yönlendirilir; girişten sonra seçim otomatik gönderilir (`GuestTeaser`, `SignInGate`, `AnswerForm`).
- Konum izni verilmezse ülke seçici (`LocationGate`): sunucuya elle ülke (`/v1/location` ülke kodu kabulü + `locationMismatch` işareti). SUNUCU İŞİ GEREKİR (küçük).
- Risk: elle ülke seçimi istatistikleri bozabilir → işaretli kayıtlar admin'de filtrelenebilir; liderlik/harita yalnız doğrulanmış konumları sayabilir (karar gerekir).

## Ayarlar: uygulamayı puanla / yorum yap
- Ayarlar'a "Uygulamayı puanla" satırı: `expo-store-review` ile uygulama içi puan penceresi (YENİ NATİVE PAKET → yeni build şart, v2.1'de uygun).
- "Mağazada yorum yaz": Android `market://details?id=com.sedomem.onequestion` (Play web bağlantısı yedek); iOS bağlantısı App Store kimliği (yayın sonrası) gelince eklenir, o zamana dek iOS'ta satır gizlenir.
- Not: puan penceresi sistem tarafından sınırlanır (yılda birkaç gösterim); düğme çalışmazsa mağaza sayfasına yönlendirilir.

## Dil (TR/EN)
- Tüm yeni metinler `src/i18n/tr.ts` ve `en.ts` sözlüklerine (yeni `discover`, `settings.rate` anahtarları), sayılar/ülke adları mevcut `countryName(lang)` ve `loc` yardımcılarıyla. Mağaza metinleri de TR/EN güncelleme notuyla.

## Teslimat
1. Faz sırası: A → B → D → C (A/B/D dönüşüm ve büyüme; C elde tutma).
2. Her faz sonu: yerel Expo testi değil, EAS preview build (APK) ile Android'de elle test (sen Android kullanıyorsun).
3. iOS: 2.0.0 Apple'da onaylanmadan 2.1 gönderilmez.
4. Mağaza metni/ekran görüntüleri: yeni özellikler için güncelleme notu (TR/EN).

## Sizden gereken kararlar
1. Elle seçilen ülke liderlik/haritaya sayılsın mı?
2. Pazar günü 19:00 özet + 20:00 hatırlatma birlikte mi, pazar 20:00 kapalı mı?
3. Faz sırası onayı ve ilk faz.

## Yapıldı (güncellemesiz, 2026-12-12)
- 20:00 hatırlatması artık dünün sonucuyla merak uyandırır: «Dün dünya %61 "Evet" dedi. Bugün ne olacak?» (yeterli oy/seçenek yoksa soru metnine döner).
- Paylaşım sayfası og:image artık PNG (`/s/og.png`, her platformda önizleme). Soru metni og:title/description'da.

## v2.1+ için eklenen öneriler (uygulama güncellemesi ister)
1. Cevap sonrası "yarının sorusu 03:00'te" geri sayımı + dünün sonuç özeti kartı
2. Seri kurtarma: akşam "serin kaybolmasın" + ödüllü reklamla seri dondurma (altyapı: `freezes`)
3. Tahmin oyunu: "Dünya ne diyecek?" cevaptan önce tahmin, sonra gerçekle karşılaştırma; haftalık "dünyayı tanıma" skoru
4. Rozetler / haftalık hedefler (7-30-100 gün, "10 ülkeden birlikte cevap" vb.)
5. Soruyu öneren kullanıcının adı soruda görünür ("Soruyu öneren: X")
6. Davet bağlantısı: ikisine de seri dondurma ödülü
7. "Beni hangi ülke anlıyor?" paylaşım kartı
8. Arkadaşla aynı soruya davet: iki cevap yan yana
9. Haftalık "dünyanın özeti" paylaşım kartı
10. Discover the World (Faz A) için `/v1/discover` sunucu ucu
Mağaza tarafı (güncellemesiz, ayrı): ekran görüntülerinde "bugünkü soru + dünya haritası" öne çıksın; Play store listing experiments.
