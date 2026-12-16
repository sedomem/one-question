# Yayınlama (tarayıcıdan, kurulum gerektirmez)

Demo statik dosyalardan oluşur (`index.html`, `styles.css`, `app.js`, `assets/`, `data/`). Derleme adımı yok.

## Seçenek 1 – Cloudflare Pages (önerilen; mevcut Worker'a dokunmaz)
1. Cloudflare paneli → Workers & Pages → Create → Pages → **Connect to Git** → `sedomem/one-question`.
2. Build command: boş. **Build output directory: `meta-demo`**. Production branch: `main`.
3. Kaydet. Adres `…pages.dev` olarak çıkar. İstersen özel alan adı bağla.
4. Reklam URL'sine `?utm_source=meta&utm_medium=paid_social&utm_campaign=ig_demo&utm_content=<reklam>` ekle.

(Repoyu bağlamak istemezsen: Pages → Upload assets ile `meta-demo` klasörünü sürükle-bırak.)

## Seçenek 2 – Mevcut Worker'dan sunmak
Worker kodunda değişiklik ve yeniden dağıtım gerektirir; üretim API'sine dokunduğu için önerilmez.

## Yayından önce
- `assets/config.js` içindeki mağaza adreslerini kontrol et.
- Telefonda gerçek Instagram'dan aç (bir hikâye bağlantısı ya da DM'de kendine gönder) ve akışı bir kez tamamla.
- Google Play bağlantısının referrer ile açıldığını doğrula.
