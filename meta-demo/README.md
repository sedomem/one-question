# One Question – Meta reklam demo

Instagram reklamından açılan, 4 ekranlı interaktif mobil web demo.

```
index.html  styles.css  app.js
assets/   config.js (mağaza adresleri, UTM, olay ayarı) · map.js (harita; tools/build-map.mjs ile üretilir)
data/     demo-data.js  ← ÖRNEK veri; gerçek sonuç değildir, açıkça etiketlidir
docs/     META-KURULUM-REHBERI · REKLAM-METINLERI · YAYINLAMA · TAKIP-YAPISI · TEST-SONUCLARI
tools/    build-map.mjs
```

Yerelde açmak için: `python3 -m http.server 8080` ve `http://localhost:8080` (telefonda aynı ağdan).
Gerçek API'ye bağlı değildir; sahte API yoktur. Yayınlama için `docs/YAYINLAMA.md`.
