const validRor = /^[0-9a-z]{9}$/;

function response(data, status = 200, cacheControl = "no-store") {
  return Response.json(data, { status, headers: { "cache-control": cacheControl, "x-content-type-options": "nosniff" } });
}

function website(value) {
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    const host = url.hostname.toLowerCase();
    if (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(host) || url.username || url.password || url.port ||
        /\.(localhost|local|internal|invalid|test|home|arpa)$/.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

async function organization(id, ror) {
  const profile = Object.hasOwn(identities, id) ? identities[id] : null;
  if (profile && (profile.aliases?.length || !profile.ror)) return profile;
  const identifier = profile ? profile.ror?.split("/").at(-1) : ror;
  if (!validRor.test(identifier ?? "")) return profile;
  try {
    const upstream = await fetch(`https://api.ror.org/v2/organizations/${identifier}`, { signal: AbortSignal.timeout(4500) });
    if (!upstream.ok) return profile;
    const data = await upstream.json();
    if (data.id !== `https://ror.org/${identifier}` || data.status !== "active" || !data.types?.includes("education")) return profile;
    const names = data.names?.map(value => value.value) ?? [];
    const location = data.locations?.[0]?.geonames_details;
    const domain = data.links?.find(link => link.type === "website")?.value ?? data.domains?.[0];
    return {
      name: profile?.name ?? data.names?.find(entry => entry.types.includes("ror_display"))?.value ?? names[0],
      aliases: [...new Set([...(profile?.aliases ?? []), ...names])],
      domain: profile?.domain ?? domain,
      country: profile?.country ?? location?.country_name,
      countryCode: profile?.countryCode ?? location?.country_code,
      state: profile?.state ?? location?.country_subdivision_name,
      ror: data.id,
      openalex: profile?.openalex,
      rankingProfiles: profile?.rankingProfiles
    };
  } catch {
    return profile;
  }
}

async function research(url, env, ctx) {
  const id = url.searchParams.get("id") ?? "";
  const ror = url.searchParams.get("ror") ?? "";
  const known = Object.hasOwn(identities, id);
  if (!known && !validRor.test(ror)) return response({ error: "Kurum kimliği bulunamadı." }, 404);
  const cacheUrl = new URL(url.pathname, url.origin);
  cacheUrl.search = known ? `id=${encodeURIComponent(id)}` : `ror=${ror}`;
  cacheUrl.searchParams.set("_", revision);
  cacheUrl.searchParams.set("_sources", Number(Boolean(env?.EPO_OPS_KEY && env?.EPO_OPS_SECRET)) + 2 * Number(Boolean(env?.USPTO_ODP_KEY)));
  const cache = typeof caches === "undefined" ? null : caches.default;
  const prior = await cache?.match(cacheUrl.href).catch(() => null);
  if (prior) return prior;

  const institution = await organization(id, ror);
  if (!institution?.name) return response({ error: "Kurum kimliği doğrulanamadı." }, 404);
  const domain = website(institution.domain);
  const results = await Promise.allSettled([
    domain ? campusSources(domain) : null,
    patentRecords(institution, grantIndex, { ops: queryOps(institution, env), odp: queryOdp(institution, env) })
  ]);
  const [campus, patents] = results.map(result => result.status === "fulfilled" ? result.value : null);
  const cacheControl = campus?.sources?.length || patents?.documentCount > 0 ? "public, max-age=1200" : "no-store";
  const result = response({ campus, patents }, 200, cacheControl);
  if (cache && cacheControl !== "no-store") ctx?.waitUntil(cache.put(cacheUrl.href, result.clone()).catch(() => {}));
  return result;
}

async function rankingHistoryFor(url) {
  const institution = await organization(url.searchParams.get("id") ?? "", url.searchParams.get("ror") ?? "");
  if (!institution?.name) return response({ error: "Kurum kimliği doğrulanamadı." }, 404);
  if (!lookupRankingHistory) return response({ error: "Sıralama geçmişi şu anda kullanılamıyor." }, 503);
  return response(lookupRankingHistory(institution), 200, "public, max-age=1200");
}

async function publicationsFor(url, env, ctx) {
  const id = url.searchParams.get("id") ?? "";
  const ror = url.searchParams.get("ror") ?? "";
  const profile = Object.hasOwn(identities, id) ? identities[id] : null;
  if (!profile && !validRor.test(ror)) return response({ error: "Kurum kimliği bulunamadı." }, 404);
  const apiKey = env?.OPENALEX_API_KEY;
  if (!apiKey) return response({ error: "Canlı yayın kaynağı yapılandırılmamış." }, 503);

  const cacheUrl = new URL(url.pathname, url.origin);
  const cacheRor = profile ? profile.ror?.match(/^https:\/\/ror\.org\/([0-9a-z]{9})$/)?.[1] : ror;
  cacheUrl.searchParams.set(cacheRor ? "ror" : "id", cacheRor ?? id);
  cacheUrl.searchParams.set("_", revision);
  const cache = typeof caches === "undefined" ? null : caches.default;
  const prior = await cache?.match(cacheUrl.href).catch(() => null);
  if (prior) return prior;

  const institution = profile ?? await organization(id, ror);
  if (!institution?.name) return response({ error: "Kurum kimliği doğrulanamadı." }, 404);
  let source;
  const publications = await queryOpenAlexArticles(institution, apiKey, undefined, failure => { source = failure; });
  if (!publications) return response({ error: "OpenAlex sayımı doğrulanamadı.", source }, 503);
  const result = response(publications, 200, "public, max-age=86400");
  if (cache) ctx?.waitUntil(cache.put(cacheUrl.href, result.clone()).catch(() => {}));
  return result;
}

function serveAsset(request, url) {
  let path = url.pathname;
  if (path === "/") path = "/index.html";
  else if (path === "/rubrik") path = "/rubrik.html";
  else if (path === "/favicon.ico") path = "/favicon.png";
  const entry = Object.hasOwn(assets, path) ? assets[path] : null;
  if (!entry) return new Response("Sayfa bulunamadı.", { status: 404 });
  const [type, content, binary] = entry;
  const body = request.method === "HEAD" ? null : binary ? Uint8Array.from(atob(content), char => char.charCodeAt(0)) : content;
  return new Response(body, { headers: { "content-type": type, "cache-control": "no-cache", "x-content-type-options": "nosniff" } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    if (url.pathname === "/api/research" && request.method === "GET") return research(url, env, ctx);
    if (url.pathname === "/api/ranking-history" && request.method === "GET") return rankingHistoryFor(url);
    if (url.pathname === "/api/publications" && request.method === "GET") return publicationsFor(url, env, ctx);
    return serveAsset(request, url);
  }
};
