# Üniversite Atlası

Türkiye’deki vakıf üniversiteleri ile dünyadaki özel üniversitelerin yıllık öğrenim ücretlerini karşılaştıran etkileşimli bir analiz aracı. Ücretleri USD cinsinden, QS sırası veya tahmini konumla birlikte gösterir.

[Canlı karşılaştırma](https://universiteatlas.atabarezz.chatgpt.site/#karsilastirma) · [Rubrik ve Türkiye sıralaması](https://universiteatlas.atabarezz.chatgpt.site/rubrik) · [Üniversite sırası hesaplayıcı](https://universiteatlas.atabarezz.chatgpt.site/rubrik#hesaplayici)

## Ekran görüntüleri

### Ücret karşılaştırması

![Yıllık öğrenim ücreti ile QS sırasını gösteren saçılım grafiği, alan ve ülke filtreleri](docs/screenshots/ucret-karsilastirmasi.png)

### Nokta özeti

![Nişantaşı Üniversitesi hekimlik ücreti ve tahmini QS sırasını gösteren kısa bilgi kutusu](docs/screenshots/ucret-ozeti.png)

### QS sırası hesaplayıcı

![Koç Üniversitesi örneğinde resmî QS ve THE sırası, tahmini sıra aralığı ve rubrik kanıtları](docs/screenshots/rubrik-hesaplayici.png)

[Ana sayfa ekran görüntüsü](docs/screenshots/anasayfa.png)

## Kullanım

- Ülke grubunu ve alanları seçerek **ücretleri karşılaştırın**. Hekimlik, tıp ve diş hekimliği kayıtlarını birleştirir. Kırmızı noktalar Türkiye’deki vakıf üniversiteleridir.
- **Grafikteki noktalar** üniversiteyi, alanı, yıllık ücreti ve QS sırasını özetler. Çizgiler hesaplanan regresyon denklemini gösterir. İçi boş bir nokta, tam ücretli YKS kontenjanı açılmamış bir liste ücretidir. Kesik çerçeve tahmini QS konumunu belirtir.
- QS bantları için **rubrik konumu** ile **bant ortası** arasında geçiş yapabilir ve yatay ekseni logaritmik ölçeğe alabilirsiniz.
- Seçili ülke ve alan filtreleriyle **karşılaştırma tablosunu Excel olarak** indirin.
- **Hesaplayıcıda** üniversite adı veya resmî web adresiyle arama yapın. Sonuç, tahmini QS konumunu veya aralığını ve rubrik kanıtlarını kaynak bağlantılarıyla gösterir.

## Veriler ve yöntem

Bu sürüm, QS 2027 ilk 1.400 bandındaki **194 yurt dışı özel üniversitesi** ile **13 Türkiye vakıf üniversitesine** ait **449 ücret kaydı** içerir. Ücret verisi ağırlıklı olarak 2026–27 dönemine aittir. Türkiye verileri yayımlanan liste ücretleri ile YKS kontenjanlarından derlenmiştir. Yaşam giderleri ve toplam eğitim maliyeti ayrı kalemlerdir.

Yurt dışı regresyonu her ücret kaydına eşit ağırlık verir. Türkiye regresyonu açık kontenjanlardaki ücretleri önce üniversite ve alan bazında medyana indirger. Her üniversitenin alan medyanı regresyona bir kez girer. Ülke filtresi karşılaştırma örneklemini ve ilgili eğilim çizgilerini günceller.

Sıralama, yayımlanan QS sıra ve bantlarını esas alır. QS sırası bulunmayan sekiz Türkiye vakıf üniversitesinin grafikteki konumu THE ve rubrikten tahmin edilir. Rubrik patent ailelerini, kampüsü, atıf etkisini, araştırma ortamını, yayın hacmini, ileri tesisleri ve Nobel/Fields göstergelerini kullanır. Grafiğin ilk sıralama kalibrasyonu 883 QS–THE eşleşmesine dayanır. [Yöntem ve kaynaklar](https://universiteatlas.atabarezz.chatgpt.site/#yontem) · [Rubrik ve model doğrulaması](https://universiteatlas.atabarezz.chatgpt.site/rubrik)

Canlı hesaplayıcı üniversite kimliğini ROR ile eşler. Kampüs puanında yurt, spor, laboratuvar, yüksek teknoloji, teknopark ve girişimci fonu için resmî kaynakları tarar. Robotik, çip, elektronik, nükleer ve radyasyon laboratuvarları ile GPU kümeleri yüksek teknoloji kanıtı olarak gösterilir. Kimya laboratuvarları laboratuvar ölçütüne girer. Her ölçüt kampüs puanına bir kez katkı yapar.

Yayın ve patent hacmi için hedef dönem 2021–2025’tir. Patentler ortak DOCDB aile kimliğine göre tekilleştirilir. Kapsama göre eldeki tesciller alt sınır olarak işaretlenir. EPO ve USPTO’nun canlı sorguları sunucu anahtarı gerektirir. TÜRKPATENT kapsamı yerel arşive ve EPO DOCDB’de teyit edilebilen belgelere bağlıdır. [OpenAlex](https://openalex.org/) · [ROR](https://ror.org/) · [EPO OPS](https://www.epo.org/en/searching-for-patents/data/web-services/ops) · [USPTO ODP](https://data.uspto.gov/apis/getting-started) · [TÜRKPATENT bültenleri](https://www.turkpatent.gov.tr/bultenler)

## Yerelde çalıştırma

Derleme ve test için Node.js 22 veya üzerini kullanın. Statik önizleme komutu Python 3 gerektirir.

```sh
node scripts/build-worker.mjs
node --input-type=module --check < dist/server/index.js
node --test scripts/test-*.mjs
python3 -m http.server 8840 --bind 127.0.0.1 --directory dist
```

Grafiği [yerel önizlemede](http://127.0.0.1:8840/#karsilastirma), rubriği [rubrik sayfasında](http://127.0.0.1:8840/rubrik.html) açın. `/api/research` üzerinden çalışan canlı kaynak taraması için `dist/server/index.js` dosyasını Cloudflare Workers uyumlu bir çalışma ortamına yükleyin. Patent servisi sır adları `.env.example` dosyasındadır. GitHub’daki bu kopya ile canlı ChatGPT Site ayrı dağıtımlardır.

| Dizin | İçerik |
| --- | --- |
| `dist/` | Arayüz, grafik, Excel şablonu ve karşılaştırma verileri |
| `worker/` | Kampüs taraması, patent sağlayıcıları ve araştırma uç noktası |
| `scripts/` | Worker derlemesi ve otomatik testler |

## Kaynaklar

- [QS Dünya Üniversite Sıralaması](https://www.topuniversities.com/world-university-rankings) ve [THE Dünya Üniversite Sıralaması](https://www.timeshighereducation.com/world-university-rankings)
- [ÖSYM 2026 YKS kılavuzu](https://www.osym.gov.tr/2026-yuksekogretim-kurumlari-sinavi-yks-yuksekogretim-programlari-ve-kontenjanlari-kilavuzu) ve [ECB döviz kurları](https://www.ecb.europa.eu/stats/exchange/eurofxref/html/index.en.html)
- [Leiden Ranking Open Edition](https://open.leidenranking.com/) ve [EPO Linked Open EP Data](https://www.epo.org/en/searching-for-patents/data/linked-open-data)

Girdi verilerinin kapsam ve yeniden kullanım koşulları ilgili veri sağlayıcılarına bağlıdır. EPO’nun [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) lisanslı açık patent verilerinden türetilmiş kayıtlar, arşiv içinde diğer kaynaklarla birleştirilmiş ve aile bazında tekilleştirilmiştir. Excel için kullanılan JSZip’in lisansı `dist/vendor/jszip-LICENSE.txt` dosyasındadır.
