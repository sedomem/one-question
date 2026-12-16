// ÖRNEK DEMO VERİSİ — gerçek One Question anket sonuçları DEĞİLDİR.
// Bu dosya gerçek API'ye bağlı değildir; yalnızca demo ekranlarını beslemek için elle yazılmıştır.
// Her ülke için seçenek yüzdelerinin toplamı 100'dür.
window.OQ_DEMO = {
  isDemo: true,
  disclaimer: 'Örnek demo verileri – gerçek anket sonuçları değildir.',
  question: 'Sence insanı en çok ne mutlu eder?',
  options: [
    { id: 'aile', label: 'Aile' },
    { id: 'ozgurluk', label: 'Özgürlük' },
    { id: 'basari', label: 'Başarı' },
    { id: 'huzur', label: 'Huzur' },
  ],
  countries: [
    { code: 'TR', name: 'Türkiye', share: { aile: 41, ozgurluk: 22, basari: 14, huzur: 23 } },
    { code: 'DE', name: 'Almanya', share: { aile: 28, ozgurluk: 31, basari: 9, huzur: 32 } },
    { code: 'JP', name: 'Japonya', share: { aile: 36, ozgurluk: 12, basari: 10, huzur: 42 } },
    { code: 'BR', name: 'Brezilya', share: { aile: 47, ozgurluk: 19, basari: 15, huzur: 19 } },
  ],
};
