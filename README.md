# Üniversite Atlası

Türkiye’deki vakıf üniversiteleri ile dünyadaki özel üniversitelerin yıllık öğrenim ücretlerini karşılaştıran etkileşimli bir analiz aracı. Ücretleri USD cinsinden, QS sırası veya tahmini konumla birlikte gösterir.

[Canlı karşılaştırma](https://universiteatlas.atabarezz.chatgpt.site/#karsilastirma) · [Rubrik ve Türkiye sıralaması](https://universiteatlas.atabarezz.chatgpt.site/rubrik) · [Üniversite sırası hesaplayıcı](https://universiteatlas.atabarezz.chatgpt.site/rubrik#hesaplayici)

## Ekran görüntüleri

Görüntüler sitenin ilk yayımından alınmıştır.

### Ücret karşılaştırması

![Yıllık öğrenim ücreti ile QS sırasını gösteren saçılım grafiği, alan ve ülke filtreleri](docs/screenshots/ucret-karsilastirmasi.png)

### Nokta özeti

![Nişantaşı Üniversitesi hekimlik ücreti ve tahmini QS sırasını gösteren kısa bilgi kutusu](docs/screenshots/ucret-ozeti.png)

### QS sırası hesaplayıcı

![Koç Üniversitesi örneğinde resmî QS ve THE sırası, tahmini sıra aralığı ve rubrik kanıtları](docs/screenshots/rubrik-hesaplayici.png)

[Ana sayfa ekran görüntüsü](docs/screenshots/anasayfa.png)

## Kullanım

- **Ülke grubu** filtresinde Tümü, Amerika harici, Amerika ve Türkiye veya Avrupa ve Türkiye’yi seçin. Amerika, ABD’yi ifade eder. İngiltere, Birleşik Krallık kapsamında Avrupa’ya dahildir. Grafik, emsal yorumları ve Excel seçili ülkeleri kullanır. [BM M49 Avrupa kapsamı](https://unstats.un.org/unsd/methodology/m49/#geo-regions)
- Hekimlik, tıp ve diş hekimliği kayıtlarını birleştirir. Kırmızı noktalar Türkiye’deki vakıf üniversiteleridir.
- **Grafikteki noktalar** üniversiteyi, alanı, yıllık ücreti ve QS sırasını özetler. Çizgiler hesaplanan regresyon denklemini gösterir. İçi boş bir nokta, tam ücretli YKS kontenjanı açılmamış bir liste ücretidir. Kesik çerçeve tahmini QS konumunu belirtir.
- QS bantları için **rubrik konumu** ile **bant ortası** arasında geçiş yapabilir ve yatay ekseni logaritmik ölçeğe alabilirsiniz.
- Seçili ülke ve alan filtreleriyle **karşılaştırma tablosunu Excel olarak** indirin. Ücret kayıtlarında özgün tutarı, para birimini, kuru, kaynakları ve varsa belgelenen burs sonrası ücreti inceleyin.
- **Hesaplayıcıda** üniversite adı veya resmî web adresiyle arama yapın. Sonuç, tahmini QS konumunu veya aralığını, 2024–2027 resmî sıralama geçmişini ve rubrik kanıtlarını kaynak bağlantılarıyla gösterir.

## Veriler ve yöntem

Bu sürüm, QS 2027 ilk 1.400 bandındaki **194 yurt dışı özel üniversitesi** ile **13 Türkiye vakıf üniversitesine** ait **449 ücret kaydı** içerir. Ücret verisi ağırlıklı olarak 2026–27 dönemine aittir. Türkiye verileri yayımlanan liste ücretleri ile YKS kontenjanlarından derlenmiştir. Yaşam giderleri ve toplam eğitim maliyeti ayrı kalemlerdir.

### Ücret kaynakları ve hekimlik emsalleri

Arşivdeki **449 ücret kaydının tamamı** bir ücret kaynağına bağlıdır. **430 kayıtta ücret dönemi** belgeli, **19 kayıtta** dönem açık kalıyor. **354 kayıtta kabul bağlantısı**, **16 kayıtta açıkça belgelenen net USD tutarı** var. Ücret bağlantıları tarihsel arşivden taşındı. Tabloda kaynağı, kabul notunu, uygulanan kuru ve eksik alanları kayıt düzeyinde inceleyebilirsiniz. Burs sonrası tutarlar ayrıca gösterilir. Grafik ve emsal hesabı grafikteki yıllık fiyatı kullanır.

Hekimlik grafiği tıp ve diş hekimliğini **tek seride** gösterir. Emsal hesabı lise veya dengi yeterlikle giriş ve önceki üniversite eğitimiyle giriş yollarını ayrı eşler. Giriş yolu teyit edilmeyen kayıtlar emsal hesabının dışında kalır. Ülke filtresi etkindir ve bir üniversite, her giriş yolunda yıllık ücretlerinin medyanıyla bir kez hesaba girer. Ücret farkının yanında eşleşen üniversite sayısı gösterilir.

Yurt dışı regresyonu her ücret kaydına eşit ağırlık verir. Türkiye regresyonu açık kontenjanlardaki ücretleri önce üniversite ve alan bazında medyana indirger. Her üniversitenin alan medyanı regresyona bir kez girer. Ülke filtresi karşılaştırma örneklemini ve ilgili eğilim çizgilerini günceller.

### Ortak sıralama modeli ve doğrulama

Grafik, Excel ve rubrik tablosu **qs2027-atlas-v1** çıktısını kullanır. Grafik 2027 için yayımlanan QS sıra veya bandını, QS sonucu bulunmayan sekiz Türk vakıf üniversitesinde ise ortak tahmini konumu gösterir. Rubrik tablosunda ve Excel’de 13 kurumun tamamının tahmini QS sırası yayımlanan sırayla birlikte yer alır.

Model, Türkiye dışındaki 864 QS–THE eşleşmesini ve 154 kurumun rubrik verisini kullanır. Rubrik patent ailelerini, kampüsü, atıf etkisini, araştırma ortamını, yayın hacmini, ileri tesisleri ve Nobel/Fields göstergelerini değerlendirir. Testlerin girdileri 2021–2024 yayın ve 2025 patent verisidir. Aynı test grupları hem yalnız THE hem rubrik modeli için eğitim dışında tutuldu.

| Eğitim dışında tutulan örneklem | Kurum sayısı | Yalnız THE | Rubrik |
| --- | ---: | ---: | ---: |
| Ülkeler | 154 | 216,37 | 209,02 |
| Kurumlar | 154 | 217,22 | 199,19 |
| Türkiye | 5 | 184,23 | 166,28 |

Değerler QS sırasına veya bant orta noktasına ortalama mutlak hatayı gösterir. Ülke testindeki 86 kesin QS sırasında hata yalnız THE ile **178,15**, rubrik ile **181,06** sıraydı. Türkiye örneklemi üç kesin sıra ve iki banttan oluşuyor. Canlı 2021–2025 kanıt kapsamı için aynı doğrulama henüz tamamlanmadı. Canlı hesaplayıcı, mevcut kanıta göre hesapladığı aralığı yayımlanan model tahmininden ayrı gösterir. [Yöntem ve kaynaklar](https://universiteatlas.atabarezz.chatgpt.site/#yontem) · [Rubrik ve model doğrulaması](https://universiteatlas.atabarezz.chatgpt.site/rubrik)

Canlı hesaplayıcı üniversite kimliğini ROR ile eşler. Kampüs puanında yurt, spor, laboratuvar, yüksek teknoloji, teknopark ve girişimci fonu için resmî kaynakları tarar. Robotik, çip, elektronik, nükleer ve radyasyon laboratuvarları ile GPU kümeleri yüksek teknoloji kanıtı olarak gösterilir. Kimya laboratuvarları laboratuvar ölçütüne girer. Her ölçüt kampüs puanına bir kez katkı yapar.

Katalogda ROR kaydı eksikse sunucu kurum adı ve ülke üzerinden tekil eşleşme arar. Atıf etkisi için 2026 Leiden Open Edition arşivindeki 2021–2024 kesirli PP(top %10) oranı kullanılır. EPO açık verisinden içe aktarılan tesciller, DOCDB aile kimliğiyle tekilleştirilerek patent satırında kısmi kanıt olarak görünür. [ROR](https://ror.org/) · [Leiden Open Edition](https://zenodo.org/records/23598718) · [EPO Linked Open EP Data](https://www.epo.org/en/searching-for-patents/data/linked-open-data)

Kampüs taramasına kurumun ROR kimliğiyle doğrulanmış resmî sayfa bağlantıları eklenebilir. Her bağlantıda kanıt yeniden aranır. Nobel ve Fields satırı, güncel akademik görevi ve ödülü iki ayrı resmî kaynaktan doğrulanan araştırmacıların alt sınırını gösterir. Patent arşivi, kuruma resmî belgelerle bağlı olduğu doğrulanan tescil sahiplerinin adlarını da eşleyebilir.

Yayın ve patent hacmi için hedef dönem 2021–2025’tir. Hesaplayıcı, doğrulanmış OpenAlex veya ROR kurum kimliğiyle bu dönemin makale sayısını sunucuda sorgular ve başarılı sayımları bir gün önbellekte tutar. Canlı sayım için `OPENALEX_API_KEY` sunucu sırrını tanımlayın. Kaynak geçici olarak kesilirse mevcut arşiv sayıları kendi kapsadığı dönemle gösterilir. Patentler ortak DOCDB aile kimliğine göre tekilleştirilir. Kapsama göre eldeki tesciller alt sınır olarak işaretlenir. EPO ve USPTO’nun canlı sorguları sunucu anahtarı gerektirir. TÜRKPATENT kapsamı yerel arşive ve EPO DOCDB’de teyit edilebilen belgelere bağlıdır. [OpenAlex](https://openalex.org/) · [ROR](https://ror.org/) · [EPO OPS](https://www.epo.org/en/searching-for-patents/data/web-services/ops) · [USPTO ODP](https://data.uspto.gov/apis/getting-started) · [TÜRKPATENT bültenleri](https://www.turkpatent.gov.tr/bultenler)

### Sıralama geçmişi ve tahmin aralığı

Hesaplayıcı 2024–2027 genel dünya sıralamalarını edisyon ve kaynak bağlantısıyla gösterir. Kesin sıralar, eşitlikler, bantlar ve THE Reporter durumu korunur. QS 2027 sonucu bulunmadığında son genel QS sırası veya kapalı bandın orta noktası tahmine girdi olur. QS geçmişi ve sayısal THE 2027 kaydı yoksa geçmiş THE tahmin aralığı rubrikle QS ölçeğine çevrilir. Bu dönüşümün birleşik kapsaması henüz ölçülmedi. [QS genel sıralama arşivi](https://www.topuniversities.com/world-university-rankings) · [THE genel sıralama arşivi](https://www.timeshighereducation.com/world-university-rankings)

QS geçmiş tahmininde yöntem seçimi 2025 ve önceki sonuçlarla yapıldı. Tahmin aralıkları 2026 sonuçlarıyla kalibre edildi ve 2027 sonuçları bağımsız test için ayrıldı. Bir yıl ileriye dönük tahminde 1.312 kurumda ortalama hata **28 sıra** oldu. Tahmin yayımlanan bandın içine düştüğünde hata sıfır, dışında kaldığında bandın en yakın sınırına uzaklık olarak hesaplandı. Kesin sıra yayımlanan 691 kurumda ortalama hata **24 sıra** oldu. Tahmin aralığı testte yayımlanan sıra veya bandın tamamını kurumların **%84,1’inde** kapsadı. Bu ölçümler QS geçmişinden yapılan tahmine aittir.

## Yerelde çalıştırma

Derleme ve test için Node.js 22 veya üzerini kullanın. Statik önizleme komutu Python 3 gerektirir.

```sh
node scripts/build-worker.mjs
node --input-type=module --check < dist/server/index.js
node --test scripts/test-*.mjs
python3 -m http.server 8840 --bind 127.0.0.1 --directory dist
```

Grafiği [yerel önizlemede](http://127.0.0.1:8840/#karsilastirma), rubriği [rubrik sayfasında](http://127.0.0.1:8840/rubrik.html) açın. `/api/research` üzerinden çalışan canlı kaynak taraması için `dist/server/index.js` dosyasını Cloudflare Workers uyumlu bir çalışma ortamına yükleyin. Patent servisi sır adları `.env.example` dosyasındadır. GitHub’daki bu kopya ile canlı ChatGPT Site ayrı dağıtımlardır.

### Veri ve modeli yeniden çalıştırma

Aşağıdaki komutlar ücret kayıtlarının arşiv üstverisiyle eşleşmesini kontrol eder ve sıralama çıktısını yayımlanmış girdilerden yeniden hesaplayarak karşılaştırır.

```sh
python3 scripts/enrich-tuition.py
python3 -m pip install -r scripts/ranking-requirements.txt
python3 scripts/fit-ranking.py --check
```

Modeli yeniden yazmak için `fit-ranking.py` komutunu `--check` seçeneği olmadan çalıştırın. Arşiv üstverisini sıfırdan üretmek için uyumlu özgün çalışma kitabına yerelden erişim ve `openpyxl` gerekir. Çalışma kitabı depoda yer almıyor.

```sh
python3 -m pip install openpyxl
python3 scripts/enrich-tuition.py --workbook /yerel/yol/atlas-arsivi.xlsx
```

Yerel sıralama geçmişini oluşturmak için sağlayıcıların resmî genel dünya tablolarından normalize edilmiş iki JSON girdisi hazırlayın. Her dosya `years` altında edisyon bazında kurum kayıtlarını, `sources` altında edisyon bağlantılarını içerir. Kurum adını, sağlayıcı kimliğini ve yayımlanan sıra etiketini koruyun. Arşiv verisi Git tarafından yok sayılır ve statik site dosyaları arasında dağıtılmaz.

```sh
node scripts/import-ranking-history.mjs /path/qs.json /path/the.json
node scripts/build-worker.mjs
```

İçe aktarıcı, resmî ham JSON dosyalarını da edisyon başına doğrudan okuyabilir. `{year}` deseni 2024–2027 olarak genişletilir. QS ham dosya kimlikleri sırasıyla `3897789`, `3990755`, `4061771` ve `4153156`dır. [QS örnek JSON](https://www.topuniversities.com/sites/default/files/qs-rankings-data/en/4061771.txt) · [THE örnek JSON](https://www.timeshighereducation.com/json/ranking_tables/world_university_rankings/2026)

```sh
node scripts/import-ranking-history.mjs --raw '/path/qs-{year}.json' '/path/the-{year}.json'
node scripts/build-worker.mjs
```

Atıf arşivini `python3 scripts/import-leiden-citations.py` ile yenileyin. EPO’nun tek kurumluk, ara sıra yapılan arşiv sorgusu için `node scripts/import-epo-linked.mjs <ROR-kimliği>` komutunu kullanın. Düzenli veya toplu veri için EPO’nun çevrimdışı veri seti gerekir.

Yerel EPO tescil dosyalarını `python3 scripts/import-epo-offline.py --help` ile içe aktarın. Başvuru sahibi ve kurum eşleşmeleri `scripts/epo-linked-applicants.json` içinde kaynaklarıyla tutulur.

| Dizin | İçerik |
| --- | --- |
| `dist/` | Arayüz, grafik, Excel şablonu ve karşılaştırma verileri |
| `worker/` | Kampüs taraması, patent sağlayıcıları ve araştırma uç noktası |
| `scripts/` | Worker derlemesi, ücret kaynağı eşleştirme, model eğitimi ve otomatik testler |

## Kaynaklar

- [QS Dünya Üniversite Sıralaması](https://www.topuniversities.com/world-university-rankings) ve [THE Dünya Üniversite Sıralaması](https://www.timeshighereducation.com/world-university-rankings)
- [ÖSYM 2026 YKS kılavuzu](https://www.osym.gov.tr/2026-yuksekogretim-kurumlari-sinavi-yks-yuksekogretim-programlari-ve-kontenjanlari-kilavuzu) ve [ECB döviz kurları](https://www.ecb.europa.eu/stats/exchange/eurofxref/html/index.en.html)
- [Leiden Ranking Open Edition](https://open.leidenranking.com/) ve [EPO Linked Open EP Data](https://www.epo.org/en/searching-for-patents/data/linked-open-data)

Girdi verilerinin kapsam ve yeniden kullanım koşulları ilgili veri sağlayıcılarına bağlıdır. EPO’nun [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) lisanslı açık patent verilerinden türetilmiş kayıtlar, arşiv içinde diğer kaynaklarla birleştirilmiş ve aile bazında tekilleştirilmiştir. Excel için kullanılan JSZip’in lisansı `dist/vendor/jszip-LICENSE.txt` dosyasındadır.
