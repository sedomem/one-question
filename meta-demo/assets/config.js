// Yayın ayarları. Gizli anahtar/şifre içermez.
window.OQ_CONFIG = {
  playUrl: 'https://play.google.com/store/apps/details?id=com.sedomem.onequestion',
  appStoreUrl: 'https://apps.apple.com/tr/app/id6845492384',
  instagramUrl: 'https://www.instagram.com/onequestion.app/',
  // Play Install Referrer için varsayılan kampanya etiketleri (reklam URL'sindeki utm_* değerleri bunların yerine geçer).
  defaultUtm: { utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: 'ig_demo' },
  // Olay takibi: null = hiçbir yere veri gönderilmez (yalnızca window.dataLayer'a yazılır).
  // Kendi toplayıcın varsa tam URL ver; yalnızca anonim olay adı + ekran/seçenek gider, kimlik/çerez yok.
  eventEndpoint: null,
};
