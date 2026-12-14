// UN M49 Europe (150) by subregion. The tuition data uses country names.
const europeanCodes = [
  "BY BG CZ HU PL MD RO RU SK UA",
  "AX DK EE FO FI GG IS IE IM JE LV LT NO SJ SE GB",
  "AL AD BA HR GI GR VA IT MT ME MK PT SM RS SI ES",
  "AT BE FR DE LI LU MC NL CH"
].join(" ").split(" ");
const regionNames = new Intl.DisplayNames("en", { type: "region" });
const europeanCountries = new Set([
  ...europeanCodes.map(code => regionNames.of(code)),
  "Czech Republic", "Holy See", "Republic of Moldova", "Russian Federation",
  "Netherlands (Kingdom of the)"
]);
const unitedKingdomCountries = new Set([
  "United Kingdom", "United Kingdom of Great Britain and Northern Ireland", "Great Britain",
  "GB", "GBR", "UK", "England", "Scotland", "Wales", "Northern Ireland", "Birleşik Krallık", "İngiltere"
]);
const isUnitedStates = country => country === "United States of America";

export function isUnitedKingdom(country) {
  return unitedKingdomCountries.has(country?.trim());
}

export const countryScopes = {
  all: {
    label: "Tümü", foreign: "Yurt dışı",
    sentence: "Yurt dışı örnekleminin tamamı seçili.", includes: () => true
  },
  "exclude-us": {
    label: "Amerika harici", foreign: "ABD dışı",
    sentence: "Yurt dışı örneklemi ABD dışındaki ülkelerden oluşuyor.",
    includes: country => !isUnitedStates(country)
  },
  "us-turkey": {
    label: "Amerika ve Türkiye", foreign: "ABD",
    sentence: "Türkiye’nin yurt dışı emsalleri ABD üniversitelerinden seçiliyor.",
    includes: isUnitedStates
  },
  "europe-turkey": {
    label: "Avrupa ve Türkiye", foreign: "Avrupa",
    sentence: "İngiltere, Birleşik Krallık kapsamında Avrupa filtresine dahil.",
    includes: country => isUnitedKingdom(country) || europeanCountries.has(country)
  }
};

export function rowsForScope(rows, scope, localCategory) {
  if (scope === "all") return rows;
  const includes = countryScopes[scope].includes;
  return rows.filter(row => row[2] === localCategory || includes(row[5]?.country));
}
