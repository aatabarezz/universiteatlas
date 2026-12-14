const criteria = [
  {
    id: "housing", label: "Öğrenci yurdu",
    topic: /\b(?:barinma|ogrenci yurt\w*|yurtlarimiz|\d+ yurt\w*|yurt hizmet\w*|konaklama (?:ve )?yeme icme|(?:kiz|erkek) yurd\w*|student (?:housing|residence\w*)|housing service|accommodation|residence halls?|dormitor\w*|huisvesting\w*|studentenhuisvesting|studentenkamers?)\b/,
    facts: /\b(?:yatak|bed capacity|capacity of dormitor\w*|dormitory services|rooms? for students|yurt kapasitesi|odalar|konaklama|kalacak yer|yurt hizmet\w*|residents?|kiz ogrenci yurdu|erkek ogrenci yurdu|individual rooms?|reserved rooms?|furnished rooms?|studentenkamers?|gemeubileerde kamers?|accommodation is guaranteed|college accommodation)\b/,
    operation: /\b(?:yurtlarimiz|yurtlarinda|ogrencilere barinma|ogrencilerimiz\w*|ogrencilerine|ogrencimize|yerleskelerimiz\w*|yurt hizmeti sun\w*|yurtlari islet\w*|kampus\w* (?:nde )?(?:icinde|yer alan|bulunan)|kalacak yer sagl\w*|our (?:campus )?dormitor\w*|office of dormitories|campus residences?|located on (?:the )?(?:main )?campus|operated by (?:the )?(?:university|directorate|department)|provides? (?:student )?(?:housing|accommodation)|residences? (?:offer|provide|are located)|residence halls? (?:offer|have|are)|colleges? (?:offer|provide) (?:\w+ ){0,4}accommodation|in college property|guaranteed for (?:all |individual )?students)\b/,
  },
  {
    id: "sports", label: "Spor alanı",
    topic: /\b(?:spor (?:tesis\w*|hizmet\w*|alan\w*|olanak\w*|merkez\w*|salon\w*)|saglik (?:ve )?spor|sportif faaliyet\w*|stadium|sports? (?:facilit\w*|cent\w*|complex|fields?|grounds?|halls?)|athletic facilities|recreation center|sportvoorziening\w*|sportfaciliteit\w*|sportaccommodatie\w*|sportcentr\w*|sportvelden|hochschulsport\w*|sportanlagen|sportzentrum|installations sportives|equipements sportifs|idrottsanlaggning\w*)\b/,
    facts: /\b(?:olimpik yuzme havuzu|yuzme havuzu|tenis kort\w*|fitness salon\w*|stadyum|swimming pool|tennis courts?|athletics? track|fitness (?:cent\w*|areas?|rooms?)|basketbol saha\w*|gyms?|gymnasiums?|sports? (?:fields?|halls?)|sports? pitches|(?:strength|cardio) areas|sportvelden|sportzalen|tennisbanen|zwembaden|fitnessruimte\w*|gebruik van de fitness|sporthallen|schwimmbad|fitnessraume|salle de sport|courts de tennis|piscine|idrottshall\w*)\b/,
    operation: /\b(?:kampus\w*|yerleske\w*|tesislerimiz|ogrenciler\w*|bunyesinde|tesislerin hizmet verme\w*|campus|students?|university members|facilities include|sports services|students? can access|toegang tot|studenten|openingstijden|kunnen gebruikmaken|hochschulangehorige\w*|studierende\w*|etudiant\w*|acces aux installations)\b/,
  },
  {
    id: "labs", label: "Laboratuvar",
    topic: /\b(?:laboratuvar\w*|laborator\w*|research labs?|research facilities|facilities (?:and )?labs|onderzoekslab\w*|onderzoeksfaciliteit\w*)\b/,
    facts: /\b(?:arastirma|research|test|deney|analiz|analysis|spectroscop\w*|mikroskop\w*|laboratory services|cihaz\w*|equipment|onderzoek|experiment\w*|apparatuur|testopstelling\w*)\b/,
    operation: /\b(?:laboratuvarlarimiz|laboratuvar yonetim (?:bilgi )?sistemi|laboratuvar rehberi|laboratuvar listesi|universite personelimiz|laboratory facilities|laboratory services|research laboratories|merkezi laboratuvar|central laboratory|(?:available|located) on campus|offers? (?:\w+ ){0,4}labs|beschikt over|beschikbaar|kunnen gebruikmaken)\b/,
  },
  {
    id: "tech", label: "Yüksek teknoloji",
    topic: /\b(?:temiz ?(?:oda|alan)\w*|clean ?room\w*|nano[ -]?(?:teknoloji|technology|fabrication|uretim)\w*|mems|mikro fabrikasyon|high performance computing|scientific computing|advanced computing|yuksek (?:basarimli|performansl[ai]) (?:hesaplama|bilgi islem)|supercomputer\w*|supercomput\w*|super ?bilgisayar\w*|field emission scanning electron microscop\w*|high resolution transmission electron microscop\w*|fe sem|hrtem|icp ms|atomik kuvvet mikroskob\w*)\b/,
    facts: /\b(?:altyapi\w*|facility|facilities|infrastructure|microfabrication|mikro uretim|fabrikasyon\w*|litografi\w*|class \d+|sinif \d+|compute nodes|gpu sunucu\w*|chip fabrication|electron microscop\w*|cihaz listesi|instrument list|spectrometr\w*|kalite altyapi\w*)\b/,
    operation: /\b(?:arastirma merkez\w*|research cent\w*|hizmet\w*|operat\w*|faaliyet goster\w*|erisim\w*|available|access|kullan\w*|sunmaktadir|sunuyor|provides?|offer\w*|equipped|sahip)\b/,
  },
  {
    id: "park", label: "Teknopark",
    topic: /\b(?:teknopark\w*|teknokent\w*|technology development zone|science park|technology park|techno ?park\w*|technopolis|research park|cyber ?park|parc scientifique|technologiepark|innovation campus|innovation district|innovatiecampus|innovatiedistrict)\b/,
    facts: /\b(?:kampus\w*|yerleske\w*|campus|research and development|university industry|ar ge|yer alan sirket\w*|incubat\w*|kulucka|teknoloji gelistirme bolge\w*|field labs?|innovation clusters?|innovatieclusters?)\b/,
    operation: /\b(?:yonetici sirket|isletmeci|universitemizin|universitemiz\w*|istirak\w*|teknokent tarafindan yonetil\w*|(?:kampus|yerleske)\w* (?:nde )?(?:faaliyet goster|bunyesinde|icinde)\w*|universite\w* (?:tarafindan|ortakliginda|ve (?:\w+ ){1,4}tarafindan|(?:\w+ ){0,3}(?:kampusunde|yerleskesinde))|university (?:owns|operates|hosts|founded|s campus|campus)|(?:located|based) (?:on|at|in) (?:the )?(?:main |university )?campus|jointly operat\w*)\b/,
  },
  {
    id: "fund", label: "Girişimci fonu",
    topic: /\b(?:girisim\w* (?:sermaye\w*|fon\w*|yatirim fonu|hibe\w*)|kulucka fonu|seed fund\w*|venture (?:capital|fund|funding)|startup (?:fund\w*|vouchers?)|entrepreneurship (?:fund\w*|vouchers?)|pre seed fund\w*|bigg yatirim|funding for (?:your|a) (?:business|startup)|financiering voor ondernemers|subsidie voor start\w*)\b/,
    facts: /\b(?:hibe\w*|yatirim\w*|destek\w*|allocation|grant\w*|funding|investment|capital|subsidie|financiering|investering)\b/,
    operation: /\b(?:yatirim yap\w*|destek sagla\w*|hibe sagla\w*|fon sagla\w*|fondan yararlan\w*|hisse karsiliginda|uygulayici kurulus|offers? (?:grants?|funding|seed)|invests? in|provides? (?:seed|grant\w*|funding|(?:\w+ ){0,6}(?:initial |early stage )investment)|administers? (?:the )?fund|investeert in|biedt (?:\w+ ){0,10}(?:investering|subsidie|financiering)|kunnen (?:een|gebruikmaken))\b/
  }
];

const specialtyFacilities = [
  {
    key: "robotics", id: "tech", label: "Robotik laboratuvarı",
    topic: /\b(?:robotic\w*|robotik\w*|robot (?:training|hand|control|laborator\w*)|robotique|robotiklabor)\b/,
    facts: /\b(?:robot arms?|robotic arms?|mobile (?:ground )?robots?|autonomous robots?|mobiele robots?|autonome robots?|humanoid\w*|robot kol\w*|otonom robot\w*|robotic systems?|motion capture|mechatronic\w*|mekatroni\w*|test ?bed\w*)\b/,
  },
  {
    key: "gpu", id: "tech", label: "GPU kümesi",
    topic: /\b(?:gpu\w*|accelerated computing|gpucluster\w*|graphic\w+ processing units?)\b/,
    facts: /\b(?:gpu (?:cluster\w*|kume\w*|nodes|dugumleri)|gpu (?:enabled|accelerated) (?:cluster\w*|compute nodes?)|(?:cluster|kume)\w* (?:of|with|ile) [2-9]\d* gpus?)\b/,
  },
  {
    key: "chip", id: "tech", label: "Çip laboratuvarı",
    topic: /\b(?:microelectronic\w*|mikro ?elektroni\w*|integrated circuits?|tumlesik devre\w*|entegre devre\w*|micro ?chips?|chip (?:design|fabrication|facility|laborator\w*)|cip (?:tasarim\w*|uretim\w*|laboratuvar\w*)|yonga\w*|vlsi|asic|semiconductor\w*|yari iletken\w*|nanofabrica\w*|halfgeleider\w*)\b/,
    facts: /\b(?:fabricat\w*|fabrikasyon\w*|uretim\w*|wafer\w*|litogra\w*|lithograph\w*|electronic design automation|devre tasarim\w*|chip design|vlsi design|process equipment|temiz ?oda\w*|clean ?room\w*|nanostructur\w*|nanodevices?)\b/,
  },
  {
    key: "electronics", id: "tech", label: "Elektronik laboratuvarı",
    topic: /\b(?:electronics?|elektronik\w*|electronique|elektroniklabor) (?:research |teaching |education |test(?:ing)? |egitim )?(?:lab\w*|laboratuvar\w*)\b|\b(?:electronics laboratories|elektronik deney laboratuvar\w*|elektroniklabor)\b/,
    facts: /\b(?:oscilloscop\w*|osiloskop\w*|signal generator\w*|sinyal uretec\w*|measurement\w*|olcum\w*|circuit board\w*|devre kart\w*|test equipment|deney duzen\w*|spectrum analy[sz]er\w*|microwave|mikrodalga)\b/,
  },
  {
    key: "chemistry", id: "labs", label: "Kimya laboratuvarı",
    topic: /\b(?:chemistry|kimya|chemical analysis|kimyasal analiz|chimie|scheikunde|chemisch\w*)\b/,
    facts: /\b(?:spectromet\w*|spektromet\w*|chromatograph\w*|kromatogra\w*|chemical analysis|kimyasal analiz|deney\w*|experiments?|synthesis|sentez|analysis instruments?|equipment|cihaz\w*|chemicals|chemicalien)\b/,
  },
  {
    key: "nuclear", id: "tech", label: "Nükleer ve radyasyon laboratuvarı",
    topic: /\b(?:nuclear (?:research|physics|engineering|laborator\w*|reactor\w*|science)|nukleer (?:arastirma|fizik|muhendislik|laboratuvar\w*|reaktor\w*|bilim\w*)|research reactor\w*|reactor (?:institute|instituut)|onderzoeksreactor\w*|kernreactor\w*|radioactive isotope\w*|radioisotope\w*|radyoaktif izotop\w*|radyasyon (?:olcum\w*|laboratuvar\w*|arastirma)|radiation (?:measurement\w*|laborator\w*|research)|laboratoire nucleaire|kernforschungslabor)\b/,
    facts: /\b(?:research reactor\w*|radiation|straling|radyasyon|iyoniz\w*|dosimetr\w*|dozimetr\w*|isotope\w*|izotop\w*|radyoaktivite\w*|radioactiv\w*|reactor\w*|reaktor\w*|onderzoeksreactor\w*)\b/,
  },
];
const multiGpu = /\b(?:[2-9]|[1-9]\d+)(?: (?:(?:x|adet) (?:nvidia|amd) (?:\w+ ){0,2})?(?:gpus?|gpu kart\w*)| (?:new |additional )?gpu (?:compute )?nodes| ?x (?:nvidia|amd) (?:tesla|a100|h100|h200|instinct)| ?(?:a100|h100|h200|v100|a40|l40s|mi300x))\b/;
const clusteredComputing = /\b(?:compute nodes?|computing nodes?|islem dugum\w*|hesaplama dugum\w*|compute cluster\w*|hesaplama kume\w*|cluster (?:de calcul|gpu)|serveurs? gpu|noeuds? de calcul)\b/;
const ownedGpuCluster = /\b(?:own|operates?|maintains?) (?:[a-z\d]+ ){0,3}gpu cluster\b/;
const installedComputeCluster = /\bcluster (?:featuring|consisting of|equipped with)\b/;
const parkActivity = /\b(?:tenant companies|companies (?:that are )?operating|(?:companies|startups) (?:are )?(?:located|based) on campus|active (?:technology |research )?companies|r d operations|faaliyetteki sirket\w*|faaliyet gosteren firma\w*|kiraci sirket\w*|bedrijven gevestigd|[1-9]\d+ (?:companies|startups|scale ups|bedrijven))\b/;
const facilityName = /\b(?:labs?|laborator\w*|laboratuvar\w*|laboratoire\w*|research cent\w*|arastirma merkez\w*|research reactor\w*|reactor (?:institute|instituut)|onderzoeksreactor\w*|reaktor\w*|clean ?room\w*|research facilit\w*|onderzoeksfaciliteit\w*)\b/;
const laboratoryUnit = /\b(?:labs?|laborator\w*|laboratuvar\w*|laboratoire\w*|clean ?room\w*|research reactor\w*|reactor (?:institute|instituut)|onderzoeksreactor\w*)\b/;
const facilityDirectory = /\b(?:list of laboratories|laboratory (?:directory|inventory|list)|research (?:and )?(?:laboratories|labs|facilities)|facilities (?:and )?labs|educational labs|laboratuvar (?:listesi|rehberi|envanteri)|arastirma laboratuvar\w*|egitim laboratuvar\w*|onderzoeksfaciliteit\w*|onderzoekslaboratoria|laboratoriumoverzicht)\b/;
const researchHub = /\b(?:research cent\w*|arastirma merkez\w*|research (?:infrastructure|support)|arastirma altyapi\w*|faculties institutes schools|core facilities|instrument list|equipment inventory|cihaz listesi|onderzoeksinfrastructuur|onderzoeksfaciliteit\w*|onderzoeksondersteuning)\b/;
const facilityOperation = /\b(?:equipped|available|includes?|provides?|offers?|hosts?|operat\w*|in use|used for|uses?|serves?|researchers can|access|arastirmaci\w*|kullan\w*|sun\w*|sahip|hizmet\w*|faaliyet goster\w*|bulunmakta\w*|beschikt over|beschikbaar|uitgerust|onderzoekers kunnen|wordt gebruikt)\b/;
const futureFacility = /\b(?:will (?:be built|open|host)|proposed|planned (?:\w+ ){0,4}(?:lab\w*|facility|reactor|cluster)|to be (?:built|established)|planlan\w*|kurulacak|acilacak|construction|insaat|gepland|in aanbouw)\b/;
const academicListItem = /\b(?:course\w*|curricul\w*|syllabus|lesson\w*|ders\w*|staj\w*|internship\w*|workshop\w*|seminar\w*|call for)\b/;

const maxRequests = 36;
const maxTotalBytes = 5_500_000;
const maxBodyBytes = 625_000;
const maxOfficialPageBytes = 850_000;
const deadlineMs = 14_000;
const perRequestMs = 3_300;
const relevantPath = /\b(?:campus|kampus\w*|yerleske\w*|sks|life|student\w*|ogrenci\w*|research|arastirma|infrastructure|altyapi|facilities|tesisler|giris\w*|innovation|inovasyon|teknoloji|technology transfer|tto|onderwijs|onderzoek\w*|innovatie\w*|ondernemerschap|studievoorlichting|praktische zaken|faculteiten|entrepreneurship)\b/;
const directHub = /\b(?:campus life|student life|prospective students?|undergraduate study|aday ogrenci\w*|adayogrenci|kampus\w* yasam\w*|ogrenci yasam\w*|sks|practical matters|praktische zaken|studentenleven|study programme orientation|studievoorlichting|innovation (?:and )?impact|innovatie impact|entrepreneurship|ondernemerschap|entrepreneuriat|sports? (?:and|en) cultur\w*|university fund|universiteitsfonds|knowledge transfer|technology transfer|venture building)\b/;
const sportsRoute = /\b(?:elite sports?|top class sports?|topsport|student sports?|sports? (?:at |and |und |en |et )(?:\w+)|hochschulsport|sportanlagen|sportzentrum|installations sportives|idrottsanlaggning\w*)\b/;
const namedFundingProgram = /\b(?:\w*grants?|fund\w*|fellowships?|accelerators?|investment|financing|financiering|grundungsforderung|fonds|bourses?)\b/;
const startupPurpose = /\b(?:start ?ups?|founders?|entrepreneurs?|entrepreneurship|venture (?:building|creation|capital|fund)|startende ondernem\w*|ondernemers|grundung\w*|entrepreneuriat|entreprenariat|amorcage)\b/;
const fundingAward = /\b(?:recipients? (?:benefit from|receive|are awarded) (?:\w+ ){0,4}funding|(?:you|founders|applicants|recipients|teams) (?:receive|can receive|are awarded) (?:\w+ ){0,4}(?:funding|a grant|grants?|a fellowship|a project budget|investment)|provides? (?:initial |seed |pre seed )?(?:funding|capital|grants?) (?:of up to|of \d+)|provides? (?:early stage |seed )?(?:equity funding|investment capital)|biedt (?:\w+ ){0,10}(?:investering|subsidie|financiering)|subvention (?:de|jusqu a) \d+|erhalten (?:\w+ ){0,4}(?:einen zuschuss|forderung))\b/;
const fundingReferral = /\b(?:external page|external (?:funding|grants?|program)|funding directory|grants? finder|foerderdatenbank|fondsenoverzicht)\b/;
const researchDirectory = /^(?:tr |en )?(?:research cent(?:ers|res)|arastirma merkezleri|merkezler ve forumlar|research centers and forums|faculties institutes schools|list (?:of )?laboratories|laboratuvar(?:lar| listesi)|(?:research|scientific) facilities|facilities (?:and )?labs|onderzoeksfaciliteit\w*|laboratoriumoverzicht)$/;
const computingRoute = /\b(?:high performance comput(?:ing|ers?)|scientific computing|advanced (?:research )?computing|research computing|computing (?:resources|facilities|clusters?)|supercomput\w*|hpc|yuksek (?:basarimli|performansl[ai]) (?:hesaplama|bilgi islem)|wind energy research|ruzgar enerjisi arastirma)\b/;
const computingEquipment = /\b(?:system|hardware|specifications?|compute nodes?|gpu|systeem|rekenknooppunten)\b/;
const parkDomain = /(?:teknopark|teknokent|technopark|sciencepark|researchpark|technologypark|cyberpark|campus|innovationdistrict)/i;
const campusInnovation = /\b(?:innovation campus|campus ecosystem|innovation ecosystem|innovation clusters?|field labs?|innovation district|innovatiecampus|innovatieclusters?|innovatiedistrict|research and development|onderzoek en ontwikkeling)\b/;
const parkInformation = /\b(?:about|campus|yerleske\w*|hakkimizda|who we are|biz kimiz|our history|notre histoire|ueber uns)\b/;
const parkMap = /\b(?:map|kaart|plattegrond|parking)\b/;
const administrative = /\b(?:stickers?|vehicles?|parking|otopark|duzenleme\w*|yonerge\w*)\b/;
const press = /\b(?:haber\w*|gazete\w*|news|press|announcements?|duyuru\w*|video\w*|conference\w*|summit\w*|zirve\w*|sempozyum\w*|congress\w*|project call|arastirma\w* cagrisi|nieuws|evenementen|evenement|agenda|stories|articles|verhalen)\b/;
const excludedAsset = /\.(?:pdf|docx?|xlsx?|pptx?|zip|rar|png|jpe?g|svg|mp4|ics|json|webp|rss)(?:$|\?)/i;
const excludedPath = /\b(?:login|giris yap|signin|admin|logout|iletisim|contact|privacy|kvkk|cookie|duyuru\w*|news|etkinlik\w*|event\w*|gallery|arama|search|player|policy)\b/;
const absence = /\b(?:bulunmamaktadir|sunulmuyor|verilmemektedir|hizmet vermiyor|insaat asamasinda|planned for construction|temporarily closed|not (?:available|provided)|does not (?:offer|provide)|no (?:student housing|residence halls|sports facilities|campus))\b/;
const housingReferral = /\b(?:yakinlardaki|universite disindaki|off campus only|municipal dormitor\w*|kyk yurt\w*|kredi ve yurtlar kurum\w*)\b/;
const housingPartnership = /\b(?:collaborates? with (?:\w+ ){0,3}housing (?:agencies|providers)|partners? with (?:\w+ ){0,3}housing (?:agencies|providers)|reserv(?:e[sd]?|ing) (?:\w+ ){0,5}(?:rooms?|student housing)|manages? (?:\w+ ){0,3}rooms?|rooms? (?:are )?(?:allocated|reserved) (?:for|among|to)|samenwerkt met (?:\w+ ){0,3}huisvesting\w*|gereserveerde (?:studenten)?kamers)\b/;
const housingReferralOnly = /\b(?:no collaboration|does not collaborate|only listed to aid|geen samenwerkingsverband)\b/;
const housingService = /\b(?:housing service|student accommodation service|huisvestingsdienst)\b/;
const housingResidents = /\b(?:students?|studenten|huurcontract|rental contract)\b/;
const collegeHousing = /\b(?:in college property|college owned (?:housing|accommodation)|colleges? (?:provide|offer) (?:\w+ ){0,4}accommodation)\b/;
const universityInvestment = /\b(?:investment arm of the university|investing university capital)\b/;

function entities(value) {
  const named = { amp: "&", nbsp: " ", lt: "<", gt: ">", apos: "'", quot: '"', ndash: "–", mdash: "—", rsquo:"’", lsquo:"‘", rdquo:"”", ldquo:"“",
    ccedil:"ç", Ccedil:"Ç", scedil:"ş", Scedil:"Ş", gbreve:"ğ", Gbreve:"Ğ", uuml:"ü", Uuml:"Ü", ouml:"ö", Ouml:"Ö",
    Idot:"İ", inodot:"ı" };
  return value.replace(/&(#x[\da-fA-F]+|#\d+|[a-zA-Z]+);/g, (raw, key) => {
    if (key[0] !== "#") return named[key] ?? raw;
    const n = key[1].toLowerCase() === "x" ? parseInt(key.slice(2),16) : Number(key.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : raw;
  });
}

function plain(html) {
  return entities(html.replace(/<[^>]*>/g," ")).replace(/\s+/g," ").trim();
}

function normalize(value) {
  return value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replaceAll("ı","i")
    .replace(/[^a-z0-9]+/g," ").trim();
}

function safeDomain(input) {
  if (typeof input !== "string" || !input.trim() || input.length > 255) return null;
  try {
    const text = input.trim();
    const url = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text);
    const host = url.hostname.toLowerCase().replace(/^www\./,"").replace(/\.$/,"");
    if (!["https:","http:"].includes(url.protocol) || url.port || url.username || url.password
      || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,60}[a-z0-9])$/.test(host)
      || /\.(?:localhost|local|internal|test|example|invalid|onion)$/.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

function within(raw, base, domain, allowHttpUpgrade = false) {
  try {
    const url = new URL(entities(raw), base);
    const host = url.hostname.replace(/\.$/,"").toLowerCase();
    if (host !== domain && !host.endsWith("." + domain)) return null;
    if ((url.protocol !== "https:" && !(allowHttpUpgrade && url.protocol === "http:")) || url.username || url.password || url.port) return null;
    url.protocol = "https:";
    url.hash = "";
    if (url.href.length > 450) return null;
    return url;
  } catch {
    return null;
  }
}

async function limitedText(response, budget, allowance) {
  const mime = response.headers.get("Content-Type") ?? "";
  if (Number(response.headers.get("Content-Length")) > allowance || mime && !/text|html|xml|octet-stream/i.test(mime)) {
    await response.body?.cancel().catch(()=>{});
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let contents = "";
  let accrued = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      accrued += value.byteLength;
      budget.bytes += value.byteLength;
      if (accrued > allowance || budget.bytes > maxTotalBytes) return null;
      contents += decoder.decode(value,{stream:true});
    }
    return contents + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function parseRobots(txt) {
  const sitemaps = [];
  const rules = [];
  let active = false;
  let hasRules = false;
  for (const line of txt.split(/\r?\n/)) {
    const match = line.split("#",1)[0].match(/^\s*([^:]+):\s*(.*?)\s*$/);
    if (!match) continue;
    const [,type,value] = match;
    if (type.toLowerCase() === "sitemap" && value) sitemaps.push(value);
    if (type.toLowerCase() === "user-agent") {
      if (hasRules) { active = false; hasRules = false; }
      active ||= value === "*" || /universiteatlas/i.test(value);
    }
    if (/^(?:allow|disallow)$/i.test(type)) {
      hasRules = true;
      if (active && value.startsWith("/")) {
        const terminal = value.endsWith("$");
        const pattern = value.slice(0,terminal ? -1 : undefined).split("*")
          .map(piece=>piece.replace(/[.+?^${}()|[\]\\]/g,"\\$&")).join(".*");
        rules.push({ re:new RegExp("^"+pattern+(terminal?"$":"")), length:value.length, allow:/^allow$/i.test(type) });
      }
    }
  }
  return { sitemaps, rules };
}

function allowed(url, rules) {
  const relevant = rules.filter(rule => rule.re.test(url.pathname + url.search));
  return !relevant.length || relevant.sort((a,b)=>b.length-a.length || Number(b.allow)-Number(a.allow))[0].allow;
}

function routeKey(url) {
  const host = url.hostname.replace(/^www\./,"");
  const path = url.pathname.replace(/\/+$/, "").replace(/^\/(?:en|nl|tr)(?=\/.+)/u, "");
  return host + path + url.search;
}

function inspectHtml(html) {
  const clean = html.replace(/<!--[\s\S]*?-->/g," ").replace(/<(script|style|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi," ");
  const title = plain(clean.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const main = clean.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0]
    ?? clean.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0]
    ?? clean.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]
    ?? clean;
  const body = main.replace(/<(nav|header|footer|aside|menu)\b[^>]*>[\s\S]*?<\/\1>/gi," ");
  const headings = [...body.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi)].map(group=>plain(group[1])).filter(Boolean);
  const sections = body.split(/<\/(?:p|li|div|tr|section|h[1-6])\b[^>]*>/gi)
    .map(plain).filter(line=>line.length >= 24 && line.length <= 1450);
  const links = [...clean.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)]
    .slice(0,3000).map(([,a,b,c,label])=>[a??b??c,plain(label)]);
  const listItems = [...body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
    .slice(0,1500).map(group=>plain(group[1])).filter(line=>line.length < 180);
  return { title, headings, sections, listItems, links };
}

function assess(page, url) {
  const titles = normalize([page.title,...page.headings].join(" "));
  const lines = page.sections.map(line=>[line,normalize(line)]).filter(([,line])=>!absence.test(line));
  const sources = [];
  for (const rubric of criteria) {
    const housing = rubric.id === "housing";
    const relevant = housing ? lines.filter(([,line])=>!housingReferral.test(line)) : lines;
    const body = relevant.map(([,line])=>line).join(" ");
    const sports = rubric.id === "sports";
    const named = rubric.topic.test(titles) || sports && sportsRoute.test(titles);
    const statements = relevant.filter(([,line]) => rubric.topic.test(line) && rubric.facts.test(line) && rubric.operation.test(line));
    const partnerHousing = housing && housingService.test(titles) && housingResidents.test(body) &&
      !housingReferralOnly.test(body) && relevant.find(([,line])=>housingPartnership.test(line) && rubric.facts.test(line));
    const collegeHousingProof = housing && named && collegeHousing.test(body) && housingResidents.test(body) &&
      relevant.find(([,line])=>/\b(?:accommodation is guaranteed|guarantees? (?:\w+ ){0,4}accommodation)\b/u.test(line));
    const ownVentureAward = rubric.id === "fund" && (namedFundingProgram.test(titles) || universityInvestment.test(body)) && !fundingReferral.test(titles) &&
      startupPurpose.test(titles+" "+body) &&
      relevant.find(([,line])=>fundingAward.test(line) && !fundingReferral.test(line) && !futureFacility.test(line));
    const sportService = sports && named &&
      relevant.find(([,line])=>rubric.facts.test(line) && /\b(?:offers?|provides?|access to|toegang tot|bietet|acces)\b/.test(line) &&
        (rubric.operation.test(line) || /\b(?:university sports?|university members|our facilities)\b/.test(line)));
    const directProof = statements[0] || partnerHousing || collegeHousingProof || ownVentureAward || sportService;
    const evidence = directProof?.[0] ?? relevant.find(([,line])=>rubric.topic.test(line) && rubric.facts.test(line))?.[0];
    const supported = rubric.facts.test(body) && rubric.operation.test(body);
    const supportingSections = ["sports","labs","tech"].includes(rubric.id) && named && supported && evidence;
    const verified = Boolean(directProof || supportingSections);
    if (verified || (named && evidence)) {
      const label = partnerHousing && !statements.length ? "Anlaşmalı öğrenci barınması" : rubric.label;
      sources.push({id:rubric.id,label,url:url.href,excerpt:evidence?.slice(0,350),verified});
    }
  }
  const inventory = facilityDirectory.test(normalize([page.title,page.headings[0] ?? "",url.pathname].join(" ")));
  const computingHardware = lines.find(([,line])=>clusteredComputing.test(line) && !futureFacility.test(line));
  const computingFacility = computingRoute.test(titles+" "+normalize(url.pathname)) ||
    Boolean(computingHardware && /\bcluster\b/.test(titles));
  const current = lines.filter(([,line])=>!futureFacility.test(line) && !academicListItem.test(line));
  const operatingGpuCluster = current.find(([,line]) => (computingFacility && ownedGpuCluster.test(line)) ||
    (installedComputeCluster.test(line) && multiGpu.test(line)));
  for (const facility of specialtyFacilities) {
    const listed = inventory && facility.key !== "gpu" && [...page.listItems,...page.headings].find(item=>{
      const label = normalize(item);
      return facility.topic.test(label) && facilityName.test(label)
        && !academicListItem.test(label) && !absence.test(label) && !futureFacility.test(label);
    });
    const named = facility.topic.test(titles) && facilityName.test(titles);
    const equipment = facility.key === "gpu" && computingFacility && computingHardware &&
      current.find(([,line])=>multiGpu.test(line));
    const statement = current.find(([,line])=>facility.topic.test(line) && facility.facts.test(line) &&
      facilityOperation.test(line) && (facility.key === "gpu" || facilityName.test(line)));
    const description = named && facility.key !== "gpu" && current.find(([,line])=>
      facility.topic.test(line) && facility.facts.test(line) && facilityOperation.test(line));
    const evidence = listed || statement?.[0] || description?.[0] ||
      (facility.key === "gpu" && operatingGpuCluster?.[0]) ||
      (equipment && [computingHardware[0], equipment[0]].join(" · "));
    if (!evidence) continue;
    const source = {id:facility.id,specialty:facility.key,label:facility.label,url:url.href,excerpt:evidence.slice(0,350),verified:true};
    sources.push(source);
    if (facility.id !== "labs" && facility.key !== "gpu" && laboratoryUnit.test(normalize(evidence+" "+titles)) &&
        !sources.some(item=>item.id==="labs" && item.verified)) {
      sources.push({ id:"labs", label:"Araştırma laboratuvarı", url:source.url, excerpt:source.excerpt, verified:true });
    }
  }
  return sources;
}

function routeSignal(url, title) {
  const pathname = decodeURIComponent(url.pathname).replace(/\.(?:html?|php)$/iu, "");
  const path = normalize(pathname);
  const combined = normalize(`${path} ${title} ${url.hostname.replace(/\./g," ")}`);
  const tail = normalize(pathname.split("/").filter(Boolean).at(-1) ?? "");
  const specialties = specialtyFacilities.filter(facility=>facility.topic.test(combined)).map(facility=>facility.key);
  const topics = criteria.filter(rubric=>rubric.topic.test(combined)).map(rubric=>rubric.id);
  const sportService = /^sports?$/u.test(tail) || sportsRoute.test(normalize(`${tail} ${title}`));
  if (sportService && !topics.includes("sports")) topics.push("sports");
  const ventureProgram = namedFundingProgram.test(tail) && startupPurpose.test(combined);
  if (ventureProgram && !topics.includes("fund")) topics.push("fund");
  const localeLanding = /^(?:en|nl|tr|de|fr|sv)$/u.test(path);
  const centralHub = /^(?:campus|research|education|student|students|entrepreneurship|onderzoek|onderwijs|studenten|research support|innovation impact|innovatie impact|forschung|studium|recherche|etudes|student life|campus life|vie de campus)$/u.test(path.replace(/^(?:en|nl|tr|de|fr|sv) /u,""));
  const anchoredHub = /\b(?:undergraduate study|entrepreneurship|founders|enterprise|student services|discover campus)\b/u.test(normalize(title)) ||
    /\bcampus\b/u.test(path) && /^(?:discover|getting to know|explore|erleben|entdecken)$/u.test(tail);
  const isServicePage = /\b(?:accommodation|barinma|housing|student housing|huisvesting\w*|sports facilities|sportvoorziening\w*|spor olanaklari|laboratories|laboratuvarlar)\b/.test(tail);
  const setting = /\b(?:altyapimiz|alt yapi|infrastructure|laboratories|laboratuvarlar|clean room|cleanroom|pre seed fund)\b/.test(path);
  const directory = researchDirectory.test(tail);
  const technologyOffice = /\btto\b/.test(combined) && topics.includes("fund");
  const hub = researchHub.test(combined) || facilityDirectory.test(combined);
  if (computingRoute.test(combined) && !specialties.includes("gpu")) specialties.push("gpu");
  const relevance = administrative.test(path) || press.test(combined) || /\/(?:19|20)\d{2}(?:\/|$)/u.test(url.pathname) ? 0
    : directory ? 15 : isServicePage || sportService || ventureProgram ? 13 : localeLanding || centralHub || anchoredHub || technologyOffice ? 12
      : setting || directHub.test(tail) ? 11 : hub || specialties.length ? 10 : directHub.test(combined) ? 8 : topics.length ? 7
        : relevantPath.test(combined) ? 2 : 0;
  return { topics, specialties, relevance };
}

export async function campusSources(rootDomain, fetcher = fetch, officialSeeds = []) {
  const domain = safeDomain(rootDomain);
  if (!domain) return {sources:[],status:"unavailable"};
  const root = new URL("https://" + domain + "/");
  const start = Date.now();
  const budget = {requests:0,bytes:0};
  const robots = new Map();
  const queued = new Map();
  const fetched = new Set();
  const officialPages = new Set();
  const result = new Map();
  let parkHost = null;
  let accessible = false;

  const verified = id => result.get(id)?.verified || specialtyFacilities.some(facility=>
    facility.id === id && result.has(facility.key));

  async function read(requestUrl, allowance, enforceRobots = false) {
    const scope = within(requestUrl.href,root,domain) ? domain : parkHost;
    if (!scope) return null;
    let url = requestUrl;
    for (let hop=0; hop<3; hop++) {
      if (budget.requests >= maxRequests || budget.bytes >= maxTotalBytes) return null;
      const remaining = Math.min(perRequestMs,deadlineMs-(Date.now()-start));
      if (remaining <= 0) return null;
      const controller = new AbortController();
      let timer;
      budget.requests++;
      try {
        const timedOut = new Promise(resolve=> {
          timer=setTimeout(()=>{ controller.abort(); resolve(null); },remaining);
        });
        const fetching = (async () => {
          const response = await fetcher(url.href, {
            method:"GET",redirect:"manual",signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer",
            headers:{Accept:"text/html, application/xml, text/plain;q=0.9, */*;q=0.1","User-Agent":"UniversiteAtlas/1.0"},
          });
          if (response.url && !within(response.url,url,scope)) {
            await response.body?.cancel().catch(()=>{});
            return null;
          }
          if ([301,302,303,307,308].includes(response.status)) {
            const to = response.headers.get("Location");
            await response.body?.cancel().catch(()=>{});
            // Older university sites sometimes advertise HTTP on a canonical-host
            // redirect. Follow only the verified domain, always over HTTPS.
            return to ? {next:within(to,url,scope,true)} : null;
          }
          if (!response.ok) {
            await response.body?.cancel().catch(()=>{});
            return null;
          }
          const text = await limitedText(response,budget,allowance);
          return text === null ? null : {url,text};
        })();
        const found = await Promise.race([timedOut,fetching]);
        if (!found || !Object.hasOwn(found,"next")) return found;
        if (!found.next || found.next.href === url.href) return null;
        if (enforceRobots && !allowed(found.next,(await robotFor(found.next)).rules)) return null;
        url = found.next;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }

  async function robotFor(url) {
    if (!robots.has(url.origin)) {
      const task=read(new URL("/robots.txt",url),72_000)
        .then(file=>{
          const parsed=parseRobots(file?.text??"");
          if (file && file.url.origin !== url.origin && !robots.has(file.url.origin)) {
            robots.set(file.url.origin,Promise.resolve(parsed));
          }
          return parsed;
        });
      robots.set(url.origin,task);
    }
    return robots.get(url.origin);
  }

  function nominatePark(raw, base, description, depth) {
    const park = criteria.find(item=>item.id==="park");
    if (!park.topic.test(normalize(description)) && !/\bcampus\b/u.test(normalize(description))) return;
    let target;
    try { target = new URL(entities(raw),base); } catch { return; }
    if (!parkDomain.test(target.hostname)) return;
    const host = safeDomain(target.href);
    if (!host || (parkHost && host!==parkHost) || !within(target.href,base,host,true)) return;
    parkHost = host;
    enqueue(new URL("/",target).href,base,description,0,true);
    if (!parkMap.test(normalize(target.pathname))) enqueue(raw,base,description,depth,true);
  }

  function enqueue(raw, base, description, depth, externalPark = false, relevanceBonus = 0) {
    const scope = externalPark ? parkHost : domain;
    const url=within(raw,base,scope,true);
    if (!url || excludedAsset.test(url.pathname) || fetched.has(routeKey(url)) || !url.pathname.startsWith("/")) return;
    if (url.search && !/^[?](?:id|page_id|lang)=[a-z\d_-]{1,16}$/i.test(url.search)) return;
    let signal;
    try {
      const path=normalize(decodeURIComponent(url.pathname));
      if (externalPark && depth > 1 && !parkInformation.test(path+" "+normalize(description))) return;
      signal=externalPark ? {topics:["park"],specialties:[],relevance:path ? 14+Number(parkInformation.test(path)) : 17}
        : routeSignal(url,description);
      if ((!signal.relevance && relevanceBonus <= 0) || excludedPath.test(path)) return;
      signal.relevance += relevanceBonus;
    } catch { return; }
    const key=routeKey(url);
    const current=queued.get(key);
    if (!current || signal.relevance > current.signal.relevance) queued.set(key,{url,signal,depth,externalPark});
  }

  async function visit(url, depth, externalPark = false) {
    if (fetched.has(routeKey(url))) return;
    fetched.add(routeKey(url));
    const rules=await robotFor(url);
    if (!allowed(url,rules.rules)) return;
    const allowance = officialPages.has(routeKey(url)) ? maxOfficialPageBytes : maxBodyBytes;
    const file=await read(url,allowance,true);
    if (!file || !/<(?:html|body|title|main)\b/i.test(file.text)) return;
    fetched.add(routeKey(file.url));
    accessible=true;
    const page=inspectHtml(file.text);
    const backlinks = externalPark && page.links.some(([href])=>within(href,file.url,domain,true));
    const sources = assess(page,file.url);
    if (backlinks) {
      const park = criteria.find(item=>item.id==="park");
      const name = normalize([page.title,...page.headings].join(" "));
      const describedPark = park.topic.test(name) || /\bcampus\b/u.test(name) &&
        campusInnovation.test(normalize(page.sections.join(" ")));
      const operating = describedPark && page.sections.find(item=>
        parkActivity.test(normalize(item)) && !futureFacility.test(normalize(item)));
      if (operating) sources.push({id:"park",label:park.label,url:file.url.href,excerpt:operating.slice(0,350),verified:true});
    }
    for (const source of sources) {
      if (externalPark && (source.id!=="park" || !backlinks || !source.verified)) continue;
      const key = source.specialty ?? source.id;
      const existing = result.get(key);
      if (!existing || (!existing.verified && source.verified)) result.set(key,source);
    }
    if (externalPark) {
      if (depth < 2 && !verified("park")) {
        for (const [href,title] of page.links) enqueue(href,file.url,title,depth+1,true);
      }
      return;
    }
    const pageTopic = normalize([page.title,...page.headings,file.url.pathname].join(" "));
    const research = researchHub.test(pageTopic);
    const categoryHub = directHub.test(pageTopic);
    const computingHub = computingRoute.test(pageTopic);
    const subdomain = file.url.hostname.replace(/^www\./,"")!==domain;
    const inventory = facilityDirectory.test(normalize([page.title,...page.headings].join(" "))) ||
      /\b(?:laboratories|laboratuvarlar|infrastructure|alt yapi)\b/.test(normalize(file.url.pathname));
    if (depth < 2 || (depth < 3 && (research || categoryHub || subdomain)) || (depth < 4 && (inventory || categoryHub || computingHub))) {
      for (const [href,title] of page.links) {
        const equipmentLink = computingHub && computingEquipment.test(normalize(title));
        if (equipmentLink) enqueue(href,file.url,`High performance computing hardware ${title}`,depth+1);
        else if (depth < 3 || computingRoute.test(normalize(href+" "+title)) ||
            specialtyFacilities.some(facility=>facility.topic.test(normalize(title)))) {
          enqueue(href,file.url,title,depth+1);
        }
        if (depth < 3 && !verified("park") && !within(href,file.url,domain,true)) nominatePark(href,file.url,title,depth+1);
      }
    }
    return file.url;
  }

  async function sitemap(raw,depth=0) {
    const url=within(raw,root,domain,true);
    if (!url || fetched.has(routeKey(url)) || depth > 1) return;
    fetched.add(routeKey(url));
    const rules=await robotFor(url);
    if (!allowed(url,rules.rules)) return;
    const file=await read(url,maxBodyBytes,true);
    if (!file) return;
    const links=[...file.text.matchAll(/<loc(?:\s[^>]*)?>([^<]+)<\/loc>/gi)].slice(0,3500).map(match=>match[1].trim());
    if (/<sitemapindex\b/i.test(file.text)) {
      await Promise.all(links.slice(0,2).map(child=>sitemap(child,depth+1)));
    } else {
      for (const href of links) enqueue(href,file.url,"",1,false,-3);
    }
  }

  // Supplemental primary links nominate pages only. Domain, robots, byte limits
  // and the usual independent evidence checks still apply to every response.
  for (const href of [...new Set(officialSeeds)].slice(0,6)) {
    if (typeof href !== "string" || !/^https:\/\//iu.test(href)) continue;
    const page = within(href,root,domain);
    if (!page) continue;
    officialPages.add(routeKey(page));
    enqueue(page.href,root,"",1,false,22);
  }
  const rootRules=await robotFor(root);
  await Promise.all([visit(root,0),sitemap(rootRules.sitemaps[0]??new URL("/sitemap.xml",root).href)]);
  if (accessible && domain.endsWith(".edu.tr")) {
    const nominations = [
      ["sks", "Kampüs yaşamı, spor tesisleri ve öğrenci yurtları"],
      ["merkezlab", "Merkezi araştırma laboratuvarı"],
      ["labsis", "Laboratuvar yönetim sistemi"],
      ["tto", "Teknoloji transfer ofisi girişimci fonu"],
    ];
    for (const [site, description] of nominations) enqueue(`https://${site}.${domain}/`,root,description,1);
  }
  while (queued.size && budget.requests < maxRequests && Date.now()-start < deadlineMs) {
    if (criteria.every(item=>verified(item.id)) &&
        specialtyFacilities.every(facility=>result.has(facility.key))) break;
    const batch=[];
    const tried=new Set();
    const value=entry=>{
      const remaining=entry.signal.topics.filter(id=>!verified(id)&&!tried.has(id)).length;
      const newSpecialties=entry.signal.specialties.filter(key=>!result.has(key)&&!tried.has(key)).length;
      const covered = entry.signal.topics.length + entry.signal.specialties.length > 0 && !remaining && !newSpecialties;
      return entry.signal.relevance+remaining*5+newSpecialties*5-entry.depth-(covered ? 4 : 0);
    };
    while (queued.size && batch.length < 3) {
      const next=[...queued.values()].sort((a,b)=>value(b)-value(a))[0];
      batch.push(next);
      queued.delete(routeKey(next.url));
      for (const id of [...next.signal.topics,...next.signal.specialties]) tried.add(id);
    }
    await Promise.all(batch.map(({url,depth,externalPark})=>
      externalPark && verified("park") ? null : visit(url,depth,externalPark)));
  }

  const sources=criteria.flatMap(({id})=>[...result.values()].filter(source=>source.id===id));
  const count=criteria.filter(({id})=>verified(id)).length;
  const status=count===criteria.length?"verified":count?"partial":accessible?"unverified":"unavailable";
  return {sources,status};
}
