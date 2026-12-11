# One Question – Geliştirme Notları (2026-12-12)

Kaynak: sahip önerileri. Sınıflandırma: **S** = yalnızca Worker/admin (uygulama güncellemesi gerekmez), **U** = mobil uygulama güncellemesi (yeni build + mağaza) gerekir.

## Durum özeti
| # | Konu | Sınıf | Durum |
|---|------|-------|-------|
| 1 | Günün sorusu yorumları cevap vermeyene kapalı | S | Zaten var: `/v1/answers` bugün için 403 `ANSWER_FIRST`; Firestore kuralları yorumu yalnızca yazarına açar; `/v1/today` teaser yorum metni içermez. İş yok. |
| 2 | Günlük / tüm zamanlar sıralamaları ayrı | S (+ küçük U) | Worker düzeltildi: `leaderboards/today.topAnswerers` artık bugünün ilk cevaplayanları (önceden tüm zamanlar listesinin kopyasıydı). Günlük beğeni zaten ayrıydı. Uygulama iki dokümanı da okuyor. U: ekranda "günlük/genel" etiketlerini netleştirmek. |
| 3 | Keşif: ülke/ülke, yaş grupları, şehir-dünya, "cevabım nerede popüler" | S + U | Veri hazır: `stats/{gün}` seçenek bazında byCountry/byCity/byAge/byGender tutuyor (≥5 gizlilik eşiği var). S: `GET /v1/compare?questionId=&a=TR&b=DE` ve yaş/şehir kırılımı uç noktaları. U: karşılaştırma ekranı. |
| 4 | Paylaşım kartı (3 format: Benim cevabım, Dünyanın cevabı, Ülkeler arası fark) | U (+ S) | U: view-shot ile 3 şablon, logo + soru + sonuç + indirme bağlantısı. S: kısa bağlantı `/s/{gün}` (mağazaya yönlendirme + OG önizleme) – şimdi yapılabilir, yeni kullanıcı kazanımını ölçer. |
| 5 | Seri anlamı: haftalık özet, ayın en istikrarlıları, geçmiş/eğilim, kategori ilgi | S + U | S: haftalık özet push'u ("Bu hafta 6/7 gün") ve aylık istikrar listesi hesaplaması (cron). U: geçmiş/eğilim ekranları, bugünkü dünya sonuçlarıyla karşılaştırma, kategori tercihi. |
| 6 | Soru kalitesi puanlama (evrensellik, denge, kültürler arası fark, tartışma, paylaşılabilirlik, tekrar riski) | S | Yalnızca admin paneli + Worker. Şimdi yapılabilir. Denge ve kültürler arası fark, arşiv `stats`'tan otomatik hesaplanabilir; kalanı editör puanı. |
| 7 | Kayıt/konum engelini azaltma (misafir seçeneğe dokununca kayıt; konum yerine ülke seçimi) | U (+ S) | U: akış değişikliği. S: konum reddedenler için elle ülke kabul eden uç nokta (`/v1/location` yalnızca ülke koduyla; `locationMismatch` işaretli). |

## Hemen yapılabilecekler (güncellemesiz)
1. #6 soru kalite puanı (admin).
2. #3 karşılaştırma API'si (uygulama kullanana dek hazır bekler).
3. #4 kısa paylaşım bağlantısı + OG sayfası.
4. #5 haftalık özet push'u ve aylık istikrar listesi.

## v2.1 uygulama güncelleme notu
- Karşılaştırma ekranı (ülke-ülke, yaş grupları, şehir-dünya, "cevabım nerede popüler") – #3
- 3 formatlı paylaşım kartı + kısa bağlantı – #4
- Kişisel geçmiş/eğilim, geçmiş cevap vs bugünkü dünya, haftalık rapor ekranı, kategori ilgisi – #5
- Misafir akışı: seçeneğe dokununca kayıt; konum yerine ülke seçimi – #7
- Sıralama sekmelerinde "günlük / genel" etiketleri – #2
- (İsteğe bağlı) bildirime tıklama takibi; şimdilik uygulama açılışı sunucuda izleniyor.
