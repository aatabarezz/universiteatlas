const openAlexOrigin = "https://api.openalex.org";

function upstreamFetch(url, options) {
  return globalThis.fetch(new Request(url, options));
}

export async function queryOpenAlexArticles(institution, apiKey, fetcher = upstreamFetch, onFailure = () => {}) {
  if (!apiKey) return null;
  const request = {
    headers: { Authorization: `Bearer ${apiKey}` },
    redirect: "manual",
    signal: AbortSignal.timeout(6500)
  };
  let stage = "institution";
  const unavailable = (status, reason) => {
    onFailure({ stage, status, reason });
    return null;
  };
  try {
    let institutionId = /^I\d+$/.test(institution.openalex ?? "") ? institution.openalex : null;
    if (!institutionId) {
      const ror = institution.ror?.match(/^https:\/\/ror\.org\/([0-9a-z]{9})$/)?.[1];
      if (!ror) return null;
      const lookup = await fetcher(`${openAlexOrigin}/institutions/ror:${ror}?select=id,ror`, request);
      if (!lookup.ok) return unavailable(lookup.status, "upstream-http");
      const record = await lookup.json();
      if (record.ror !== institution.ror) return unavailable(lookup.status, "identity-mismatch");
      institutionId = record.id?.match(/^https:\/\/openalex\.org\/(I\d+)$/)?.[1];
      if (!institutionId) return unavailable(lookup.status, "identity-missing");
    }

    const works = new URL("/works", openAlexOrigin);
    works.searchParams.set("filter", `institutions.id:${institutionId},type:article,from_publication_date:2021-01-01,to_publication_date:2025-12-31`);
    works.searchParams.set("per_page", "1");
    works.searchParams.set("select", "id");
    stage = "works";
    const upstream = await fetcher(works.href, request);
    if (!upstream.ok) return unavailable(upstream.status, "upstream-http");
    const count = (await upstream.json()).meta?.count;
    return Number.isSafeInteger(count) && count >= 0 ? { count, institutionId } : unavailable(upstream.status, "count-missing");
  } catch (error) {
    const reason = ["TypeError", "TimeoutError", "SyntaxError", "AbortError"].includes(error?.name) ? error.name : "UnknownError";
    const message = String(error?.message ?? "").toLowerCase();
    const kind = ["illegal invocation", "network", "fetch failed", "redirect", "url", "header", "signal", "unsupported", "not allowed", "abort"]
      .find(term => message.includes(term));
    return unavailable(null, kind ? `${reason} (${kind})` : reason);
  }
}
