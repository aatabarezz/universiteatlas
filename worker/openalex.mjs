const openAlexOrigin = "https://api.openalex.org";

export async function queryOpenAlexArticles(institution, apiKey, fetcher = fetch) {
  if (!apiKey) return null;
  const request = {
    headers: { Authorization: `Bearer ${apiKey}` },
    redirect: "error",
    signal: AbortSignal.timeout(6500)
  };
  try {
    let institutionId = /^I\d+$/.test(institution.openalex ?? "") ? institution.openalex : null;
    if (!institutionId) {
      const ror = institution.ror?.match(/^https:\/\/ror\.org\/([0-9a-z]{9})$/)?.[1];
      if (!ror) return null;
      const lookup = await fetcher(`${openAlexOrigin}/institutions/ror:${ror}?select=id,ror`, request);
      if (!lookup.ok) return null;
      const record = await lookup.json();
      if (record.ror !== institution.ror) return null;
      institutionId = record.id?.match(/^https:\/\/openalex\.org\/(I\d+)$/)?.[1];
      if (!institutionId) return null;
    }

    const works = new URL("/works", openAlexOrigin);
    works.searchParams.set("filter", `institutions.id:${institutionId},type:article,from_publication_date:2021-01-01,to_publication_date:2025-12-31`);
    works.searchParams.set("per_page", "1");
    works.searchParams.set("select", "id");
    const upstream = await fetcher(works, request);
    if (!upstream.ok) return null;
    const count = (await upstream.json()).meta?.count;
    return Number.isSafeInteger(count) && count >= 0 ? { count, institutionId } : null;
  } catch {
    return null;
  }
}
