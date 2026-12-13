import assert from "node:assert/strict";
import test from "node:test";
import { queryOpenAlexArticles } from "../worker/openalex.mjs";

const key = "test-bearer";
const ror = "https://ror.org/012345678";

test("verifies the ROR match and uses the fixed article window with server-only authentication", async () => {
  const calls = [];
  const result = await queryOpenAlexArticles({ ror }, key, async (input, options) => {
    const url = new URL(input);
    calls.push(url.pathname);
    assert.equal(url.origin, "https://api.openalex.org");
    assert.equal(url.href.includes(key), false);
    assert.equal(options.headers.Authorization, `Bearer ${key}`);
    assert.equal(options.redirect, "manual");
    if (calls.length === 1) return Response.json({ id: "https://openalex.org/I123", ror });
    assert.equal(url.searchParams.get("filter"), "institutions.id:I123,type:article,from_publication_date:2021-01-01,to_publication_date:2025-12-31");
    return Response.json({ meta: { count: 128 } });
  });
  assert.deepEqual(calls, ["/institutions/ror:012345678", "/works"]);
  assert.deepEqual(result, { count: 128, institutionId: "I123" });
});

test("does not treat nonmatching institutions or failed API calls as zero publications", async () => {
  const unset = await queryOpenAlexArticles({ ror }, undefined, () => assert.fail("unexpected request"));
  const mismatch = await queryOpenAlexArticles({ ror }, key, async input => {
    assert.match(String(input), /\/institutions\/ror:/);
    return Response.json({ id: "https://openalex.org/I123", ror: "https://ror.org/092345678" });
  });
  const limited = await queryOpenAlexArticles({ openalex: "I123" }, key, async () => new Response(null, { status: 429 }));
  const zero = await queryOpenAlexArticles({ openalex: "I123" }, key, async () => Response.json({ meta: { count: 0 } }));
  assert.deepEqual([unset, mismatch, limited], [null, null, null]);
  assert.deepEqual(zero, { count: 0, institutionId: "I123" });
});
