import assert from "node:assert/strict";
import test from "node:test";
import { resolveRorProfile } from "../worker/ror-identity.mjs";

const profile = { name: "Coastal Technical University", country: "Netherlands", domain: null };
const id = "https://ror.org/012345678";
const record = (ror, country, kind = "education") => ({
  id: ror, status: "active", types: [kind],
  names: [{ types: ["ror_display"], value: profile.name }, { value: "Kust Technische Universiteit" }],
  locations: [{ geonames_details: { country_name: country, country_code: country.endsWith("Netherlands") ? "NL" : "US" } }],
  links: [{ type: "website", value: "https://tech.example.nl" }]
});

test("fills a sparse catalogue identity with the unique exact, in-country ROR result", async () => {
  const match = await resolveRorProfile(profile, "098765432", async raw => {
    const url = new URL(raw);
    assert.equal(url.pathname, "/v2/organizations");
    assert.equal(url.searchParams.get("query"), profile.name);
    return Response.json({ items: [record("https://ror.org/098765432", "United States"), record(id, "The Netherlands")] });
  });
  assert.equal(match.ror, id);
  assert.equal(match.countryCode, "NL");
  assert.match(match.domain, /tech\.example\.nl$/);
  assert.ok(match.aliases.includes("Kust Technische Universiteit"));
});

test("does not borrow identity from an ambiguous match or a non-university", async () => {
  const second = "https://ror.org/098765432";
  const ambiguous = await resolveRorProfile(profile, null, async () => Response.json({ items: [
    record(id, "Netherlands"), record(second, "Netherlands")
  ] }));
  const invalid = await resolveRorProfile(profile, null, async () => Response.json({ items: [record(id, "Netherlands", "company")] }));
  assert.equal(ambiguous, profile);
  assert.equal(invalid, profile);
});

test("matches a registry acronym exactly and connects an alternate institutional title without merging a component", async () => {
  const acronym = { ...record(id, "Netherlands"), names: [{ value: "CTU", types: ["acronym"] }] };
  const byAcronym = await resolveRorProfile({ ...profile, name: "CTU" }, null,
    async () => Response.json({ items: [acronym] }));
  assert.equal(byAcronym.ror, id);
  const umbrella = { ...profile, name: "Paris Applied Science Institute – Research University Paris", country: "France" };
  const items = [{ ...record(id, "France"), names: [{ value: "Université Paris Applied Science Institute" }] },
    { ...record("https://ror.org/098765432", "France"), names: [{ value: "Paris Applied Science Institute Music School" }] }];
  const byName = await resolveRorProfile(umbrella, null, async input => {
    assert.equal(new URL(input).searchParams.get("query"), "Paris Applied Science Institute");
    return Response.json({ items });
  });
  assert.equal(byName.ror, id);
});
