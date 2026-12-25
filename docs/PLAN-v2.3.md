# One Question 2.3.0 – teknik sözleşme (tüm ajanlar için bağlayıcı)

Onaylı kapsam: A1–A9, B1–B9, C1, C2, C4, C5, C7. **Kapsam dışı:** gruplar (C3), davet ödülü (C6), D maddeleri. Yeni özellik uydurma.

## Global Constraints
- Eski sürümler (2.1.x, 2.2.0) sunucu yayınlandıktan sonra AYNEN çalışmalı. API'ye yalnız ek yapılır; mevcut alan/hata kodu değişmez.
- Mevcut kodda minimal değişiklik; yardımcıları yeniden kullan (kopya yazma); yeni bağımlılık yalnız burada adı geçenler.
- İstemci Firestore'a yazmaz. Tüm UI metni TR + EN. Türkçe metin sen dilinde, kısa, doğal; uzun tire kullanma.
- Gizli bilgi, token, anahtar repoya/log'a/rapora yazılmaz. Üretim sistemine, mağazaya, konsola dokunma; push yapma. Yalnız kendi worktree dalına commit.
- Reklam: Bugün/cevap/sonuç ekranında ve MİSAFİR oturumda hiç reklam/UMP/ATT yok. AD_ID izni ve AdMob kimlikleri değişmez.
- Erişilebilirlik: accessibilityRole/Label; reduce-motion'da animasyon anında biter; ses ayardan kapanır.
- Expo SDK 58: API'yi ezberden yazma, sürümlü dokümanı oku (https://docs.expo.dev/versions/v58.0.0/...). `npx expo install` kullan.
- Bitirmeden: mobile `npx tsc --noEmit`, `npm run release-check`, testler; worker `npx tsc --noEmit`, `npx vitest run`, `npx wrangler deploy --dry-run --outdir dist`.

## 1. Misafir (Firebase anonymous auth)
- Token'da `firebase.sign_in_provider === 'anonymous'` → `AuthUser.anonymous = true`.
- `POST /v1/answers` ek gövde alanları: `ageConfirmed?: true`, `lang?: 'tr'|'en'`. Anonim kullanıcı için: profil/nickname aranmaz; `ageConfirmed !== true` → 400 `AGE_CONFIRM_REQUIRED`; yorum gönderilirse 403 `PROFILE_REQUIRED`; `type:'text'` soruda 403 `PROFILE_REQUIRED`. users/{uid} yoksa aynı commit'te oluşturulur: `{guest:true, lang, country, countrySource, streak.., freezes:0, suggestCredits:0, totalAnswers, createdAt}` (nickname YOK).
- Misafir cevabı `status:'guest'`, `nickname:null`. Bu sayede mevcut `status=='visible'` sorgularının (liste, teaser, liderlik) hiçbirine girmez. İstatistiğe (total, byOption, byCountry) girer.
- Ülke: users'ta ülke yoksa (misafir VEYA üye) `request.cf.country` geçerli ISO ise kullanılır, `countrySource:'ip'`, city null. Yoksa mevcut 403 `LOCATION_REQUIRED`. 'ip' byCountry'ye sayılır, byCity'ye sayılmaz; 'manual' davranışı aynı.
- Kötüye kullanım: misafir cevabında günlük IP sınırı 50 (operatör NAT'ı): `guestIps/{day}_{sha256(day|ip|FIREBASE_SA private key'inden türetilmiş tuz)}` sayaç; aşınca 429 `GUEST_LIMIT`. Ham IP saklanmaz; cron gün <= bugün-2 olanları siler. 12 ay etkin olmayan misafirler (cevap ve pushTokens.lastSeenAt/updatedAt yok) cron'da `deleteAccount` ile küçük partiler hâlinde silinir.
- Misafir şunları kullanabilir: /me, POST /answers, /stats, /discover, /compare*, /friend/*, /push/register, /location/manual, /account (DELETE). Diğer tüm uçlar (GET /answers, translate, likes, reports, blocks, suggestions, GPS location) anonim için 403 `PROFILE_REQUIRED`. Ülke bugünkü cevaptan sonra değişirse istatistik yeniden yazılmaz.
- `GET /v1/me` anonimde `guest:true` döner. 
- **Yükseltme:** istemci `linkWithCredential` → uid aynı kalır. `POST /v1/profile` ilk nickname yazımında `guest` alanını kaldırır. Misafirken verilen cevaplar ASLA sonradan yayımlanmaz: `status:'guest'` kalır (istatistik, geçmiş, seri ve totalAnswers'ta sayılır).
- **Birleştirme:** `POST /v1/guest/merge {guestToken}` (Authorization: asıl hesabın token'ı). guestToken doğrulanır, anonymous olmalı, uid farklı olmalı. Misafirin her cevabı için: asıl hesapta o gün yoksa `status:'guest'` korunarak taşınır (yeni answer id; istatistikte boyutlar asıl kullanıcıya göre düzeltilir; bugünkü ise computeStreak uygulanır; totalAnswers+1), varsa misafir cevabı silinip istatistik eksiltilir. Asıl hesabın profili yoksa 409 `PROFILE_REQUIRED` (istemci profilden sonra tekrar çağırır). friendLinks sahipliği taşınır. Sonra misafir kullanıcı `deleteAccount` ile silinir. İdempotent. Yanıt `{moved, dropped}`.

## 2. İstatistik gizliliği (B3)
- Ham sayaçlar `statsRaw/{day}` koleksiyonuna taşınır (kurallarda varsayılan ret). `stats/{day}` = `privacyStats(raw)` yayımlanmış kopya (eski istemciler bunu okumaya devam eder).
- Worker'daki TÜM okuma/yazmalar raw kullanır. Tek yardımcı modül `worker/src/lib/stats.ts`: `ensureRaw(fs, day)` (raw yoksa stats'tan `exists:false` ile kopyalar; increment'ten ÖNCE çağrılır), `readRaw`, `publishStats(fs, day)`. Her değişiklikten sonra publish; `*/15` cron bugünü ve dünü yeniden publish eder; tüm geçmiş için bir kerelik backfill (KV işareti `stats:raw:v1`).
- Yeni uç `GET /v1/stats?days=YYYY-MM-DD[,…]` (auth, en fazla 31 gün) → `{stats:{[day]: Stats|null}}` hep privacyStats'lı; bugün için kendi cevabı yoksa o gün `null` ve `locked:[day]`.
- Kurallar: `stats` → oturum açık VE (admin || o günün kendi cevabı var || o günün sorusu `archived`). Mobil 2.3 Firestore'dan stats okumaz.

## 3. Ölçüm (B1) ve hata takibi (B2) — kimliksiz
- `POST /v1/events` (auth yok) `{platform:'ios'|'android', version, events:[{name, age?}]}` ≤20 olay. İzinli adlar: `first_open, open, onboarding_done, option_tap, answer_guest, answer_member, reveal_view, signup_view, signup_done, share_open, share_done, friend_link_created, friend_link_opened, friend_guess, persona_view, persona_share, push_prompt, push_granted, widget_open`. `open` için `age` = ilk açılıştan bu yana gün (0..400). Yanıt 204.
- Sunucu yalnız `funnel/{UTC gün}` belgesinde toplam sayaç artırır: `ev.{name}`, `evp.{platform}.{name}`, `age.d{n}` (n ∈ 0,1,2,3,7,14,30). Cihaz/kullanıcı kimliği GÖNDERİLMEZ, SAKLANMAZ. İstemci yalnız izin verildiyse gönderir. Cloudflare `ratelimits` binding ile IP başına sınır.
- İstemci her olayı günde en fazla bir kez gönderir (friend_* ve share_* hariç); çevrimdışı kuyruk ≤50. D1 = age.d1[gün]/ev.first_open[gün-1].
- `metrics.dau` = funnel open sayısı (yoksa answers).
- `POST /v1/client-error` (auth yok) `{platform, version, message≤300, stack≤2000, screen≤60, fatal}` → `clientErrors/{sha(version|message|ilk stack satırı)}` {count, firstAt, lastAt, …}. E-posta/uid/token benzeri dizeler istemcide ve sunucuda maskelenir. Admin'de liste. lastAt'i 90 günden eski kayıtlar silinir.

## 4. Arkadaş tahmini (C1)
- `POST /v1/friend/links {questionId}` (o soruyu cevaplamış herkes; choice soru; son 7 gün) → `{code, url}`; aynı kullanıcı+soru için günlük en fazla 20 link. Belge `friendLinks/{code}`: ownerUid, ownerName (nickname | null), lang, questionId, optionId, createdAt, expiresAt(+14 gün), guessCount, lastGuess. code = 10 karakter kriptografik rastgele base58.
- `GET /v1/friend/links` → son 30: `[{code, questionId, questionText, options, optionId, createdAt, guesses:[{correct, same, createdAt}]}]`.
- Web sayfası `GET /t/:code` (TR/EN, noindex, no-store): 1) "X bu soruya ne dedi?" tahmin, 2) "Peki sen?" kendi cevabı, 3) sonuç + mağaza düğmeleri (buildPlayUrl utm_source=friend). Sahibin cevabı HTML'de ve GET'te ASLA bulunmaz; sayfa gönderen seçimini tahminden önce açıklamaz.
- `POST /t/:code/guess {guess, own}` → `{ownerOption, correct, same}`. Link başına en fazla 20 tahmin (410 `LINK_FULL`), süresi dolmuş 410 `LINK_EXPIRED`. IP rate limit. Serbest metin YOK (isim dahil). Dünya istatistiğine sayılmaz. localStorage ile tekrar açılışta sonuç gösterilir. İlk 3 tahminde sahibine push (varsa token): TR "Bir arkadaşın tahminini yaptı 👀 Bildi mi, gel bak."
- "Kime gönderdin?" etiketi YALNIZ cihazda (AsyncStorage) tutulur; sunucuya gitmez.
- deleteAccount friendLinks'i de siler. Cron süresi dolanları siler.

## 5. Kişi kartı ve hafta özeti (C2) — istemcide hesap
- `mobile/src/lib/persona.ts` saf fonksiyon + test. Girdi: kendi cevapları + /v1/stats. 7 cevaptan önce ilerleme (`5/7`). Karşılaştırma yalnız toplamı ≥5 olan günlerde; yeterli gün (≥4) yoksa kişinin kendi verisine dayalı tip (kategori çeşitliliği, düzen). Eğlenceli dil; psikolojik teşhis/iddia yok. Paylaşılabilir kart (view-shot, link yok).

## 6. Az oy görünümü (B5)
- `total < 20` bucket'ta yüzde ve % çubuğu yok: "Bugün 6 kişi cevapladı, 4'ü seninle aynı" + her seçenek için kişi noktaları/adet. total=1: "İlk cevap senden. Bir arkadaşını çağır." Eşik sabiti tek yerde `LOW_VOTES = 20`. Paylaşım kartları da uyar (0%/100% basma).

## 7. Sonuç anı (B6)
- Sıra: seçim → diğerleri geri çekilir + hafif haptik → 500 ms bekleyiş → tek hareketle açılış; "nokta" motifi (logodaki soru işaretinin noktası = senin cevabın) kalabalıktaki yerine gider. Çoğunluk/azınlık için farklı haptik ve farklı iki notalı ses. Yalnız yeni cevaptan hemen sonra; ekrana dönüşte oynamaz. Paket `expo-audio`; sessiz modda çalmaz, müziği kesmez; Ayarlar'da "Ses" anahtarı. RECORD_AUDIO / FOREGROUND_SERVICE izinleri manifestte OLMAMALI.

## 8. Seri ve geri sayım (C5)
- 20:00 push: canlı seri ≥2 ise TR "🔥 {n} günlük serin bu gece bitiyor" (dondurma hakkı varsa "🔥 {n} günlük serin seni bekliyor") / EN eşdeğeri; değilse mevcut metin.
- İstemci: sonuçtan sonra "Yarının sorusu" geri sayımı; dün kaçırılmış, freezes=0 ve seri kurtarılabilirken bilgi kartı → Profil'deki mevcut ödüllü dondurma akışına yönlendirir (Bugün ekranında reklam açılmaz).
- İlk sonuçtan sonra bağlam içi bildirim izni kartı (misafir dahil). Eski "kayıttan hemen sonra izin" kaldırılır.

## 9. Soru öneren adı (C7)
- `POST /v1/suggestions` ek alan `showName?: boolean` (yoksa false). Ekran: "Sorun seçilirse adınla yayınlansın mı?" Evet / Hayır; ön seçim yok, seçmeden gönderilemez.
- Admin öneriyi soruya çevirince showName ise soruya `suggestedBy: "<nickname>"` (yalnız takma ad, uid yok). Hesap silinince/banlanınca kaldırılır. Mobil QuestionCard ve arşivde "Soruyu öneren: X".

## 10. Ana ekran aracı (C4)
- `expo-widgets` (iOS + `enableAndroid`). İçerik: bugünün sorusu, seri, cevaplandı/cevaplanmadı. Dokununca Bugün ekranı. Kişisel cevap gösterilmez. Uygulama açılınca/cevaplanınca güncellenir; gün eskidiyse "Yeni soru hazır" gösterir.

## 11. Yapılandırma
- Sürüm 2.3.0. `expo-updates` (runtimeVersion policy `appVersion`, kanal production/preview). `IOS_APP_STORE_ID=6845492384` eas.json'da.
- Mobil test: `vitest` yalnız saf mantık dosyaları için (`mobile/test/*.test.ts`).

## Mobil dosya sahipliği
- **M1 (akış):** auth/AuthProvider, app/_layout, app/(tabs)/index, onboarding, sign-in, profile-setup, LocationGate, AnswerForm, GuestTeaser, SignInGate, hooks/data, hooks/report (yalnız stats kaynağı), services/{pendingAnswer,push,events,errors}, SessionEffects, ErrorBoundary, world/archive/profile ekranlarının misafir hâli, i18n/ns-flow.ts.
- **M2 (sonuç ve paylaşım):** Results, ResultBars, OptionCard, Breakdown, ShareCard/ShareSheet, hooks/share, components/reveal/*, services/sound, settings'e Ses satırı, assets/sounds, i18n/ns-reveal.ts.
- **M3 (özellikler):** components/friends/*, components/persona/*, lib/persona, hooks/friends, components/NextQuestionCard, components/StreakRescueCard, app/suggest, QuestionCard (suggestedBy), i18n/ns-features.ts.
- **M4 (yerel yapı):** package.json, app.config.ts, eas.json, release-check, widgets/*, services/widget, vitest kurulumu, .eas/workflows, i18n/ns-widget.ts.
- Ortak imzalar (M1 yerleştirir, M2/M3/M4 yazar; yoksa geçici stub, birleştirmede gerçek dosya kazanır):
  - `components/friends/FriendGuessCard` `{question: Question; myOption: OptionId}`
  - `components/persona/PersonaCard` `{uid: string; refreshKey: unknown}` (Profil)
  - `components/NextQuestionCard` `{}` ; `components/StreakRescueCard` `{me: MeResponse}`
  - `components/Results` mevcut prop'lar + `animate?: boolean` (M1 yeni cevaptan sonra true verir)
  - `services/events` `track(name: EventName, opts?: {age?: number}): void` (M1 yazar)
  - `services/sound` `playReveal(kind: 'majority'|'minority'|'neutral'): void`, `useSoundPref(): [boolean, (v:boolean)=>void]`
  - `services/widget` `updateWidget(v: {question: string; day: string; answered: boolean; streak: number; lang: Lang}): void`
  - `useAuth()` ekleri: `isAnonymous: boolean`, `isMember: boolean` (profilli gerçek hesap), `ensureGuest(): Promise<boolean>`; anonimde `me` dolu ve `me.guest === true`, `meStatus:'ready'`.
  - i18n: her ajan kendi ns dosyasını yazar, `i18n/tr.ts`/`en.ts`'ye tek satır ekler (mevcut ns desenine bak).
- Anonim sağlayıcı kapalıysa (`auth/admin-restricted-operation`, `auth/operation-not-allowed`) veya ağ hatasında istemci eski akışa düşer (seçimi sakla → giriş).
- `linkWithCredential` `auth/credential-already-in-use` verirse: misafir ID token'ını ÖNCEDEN al, asıl hesaba gir, `/v1/guest/merge` çağır. Apple credential ikinci kez kullanılamayabilir (`missing-or-invalid-nonce`): o zaman Apple penceresi bir kez daha açılır.
