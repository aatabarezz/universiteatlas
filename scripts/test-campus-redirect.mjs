import assert from "node:assert/strict";
import test from "node:test";
import { campusSources } from "../worker/campus.mjs";

const bare = "https://example.edu";
const canonical = "https://www.example.edu";
const html = content => new Response(`<html><body><main>${content}</main></body></html>`, {headers: { "content-type": "text/html" }});

test("upgrades a verified host redirect to HTTPS and finds its official accommodation page", async () => {
  const visited = [];
  const fetcher = async value => {
    const url = new URL(value);
    visited.push(url.href);
    if (url.origin === bare) {
      return new Response(null, { status: 301, headers: {location: `http://www.example.edu${url.pathname}`} });
    }
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
    if (url.pathname === "/") return html('<a href="/accommodation">Accommodation</a>');
    if (url.pathname === "/accommodation") {
      return html('<h1>Student accommodation</h1><p>Residence halls provide accommodation on campus, including individual rooms and support for students.</p>');
    }
    return new Response(null, { status: 404 });
  };
  const result = await campusSources("example.edu", fetcher);
  assert.ok(visited.includes(`${canonical}/accommodation`));
  assert.ok(visited.every(url => url.startsWith("https://")));
  assert.ok(result.sources.some(source => source.id === "housing" && source.verified));
});

test("does not follow redirects to an unrelated domain", async () => {
  const visited = [];
  const result = await campusSources("example.edu", async url => {
    visited.push(url);
    return new Response(null, { status: 301, headers: { location: "http://outside.edu/campus" } });
  });
  assert.equal(result.status, "unavailable");
  assert.ok(visited.every(url => url.startsWith(bare + "/")));
});

test("discovers specialty facilities and a reciprocal, operating science park", async () => {
  const school = "https://example.edu";
  const park = "https://example-researchpark.org";
  const pages = new Map([
    [school + "/", `<a href="/research-centers">Research Centers</a>
      <a href="/list-laboratories">List of laboratories</a>
      <a href="${park}/en">Research Park</a>`],
    [school + "/list-laboratories", `<h1>List of Laboratories</h1><ul>
      <li>Robot Hand Laboratory</li><li>Integrated Circuit Design Laboratory</li>
      <li>Electronics Laboratory</li><li>Chemical Analysis Laboratory</li>
      <li>Radioactive Isotope Laboratory</li></ul>`],
    [school + "/research-centers", '<a href="https://science.example.edu/">Wind Energy Research Center</a>'],
    ["https://science.example.edu/", '<a href="/laboratories">Laboratories</a>'],
    ["https://science.example.edu/laboratories", `<h1>Laboratories</h1>
      <a href="/laboratories/yuksek-performansla-hesaplama">Yüksek Performansla Hesaplama</a>`],
    ["https://science.example.edu/laboratories/yuksek-performansla-hesaplama", `<h1>Yüksek Performansla Hesaplama</h1>
      <ul><li>1 head node and 16 compute node HPC servers</li>
      <li>Total GPU: 12 x Nvidia K20 GPU</li></ul>`],
    [park + "/en", '<a href="/en/about">About the research park</a>'],
    [park + "/en/about", `<h1>Example Research Park</h1>
      <p>The university operates the research park on its campus with laboratories for research and development.</p>
      <a href="${school}/">Example University</a>`],
  ]);
  const result = await campusSources("example.edu", async value => {
    if (value.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /");
    return pages.has(value) ? html(pages.get(value)) : new Response(null, {status:404});
  });
  assert.deepEqual(
    result.sources.filter(source=>source.specialty && source.verified).map(({specialty})=>specialty).sort(),
    ["chemistry","chip","electronics","gpu","nuclear","robotics"],
  );
  assert.equal(result.sources.find(s=>s.id==="park" && s.verified)?.url, park + "/en/about");
});

test("does not count planned purchases, courses, NMR, or an unconfirmed affiliate", async () => {
  const park = "https://vendor-researchpark.org";
  const result = await campusSources("example.edu", async value => {
    if (value.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /");
    if (value === "https://example.edu/") return html(`
      <a href="/list-laboratories">List of Laboratories</a>
      <a href="/gpu-cluster">GPU Cluster</a>
      <a href="/high-performance-computing">High Performance Computing Laboratory</a>
      <a href="${park}/en">Research Park</a>`);
    if (value.endsWith("/list-laboratories")) return html(`<h1>List of Laboratories</h1><ul>
      <li>Robotics Laboratory Course</li><li>Nuclear Magnetic Resonance Spectroscopy Laboratory</li>
      <li>Planned Integrated Circuits Laboratory to be established</li>
      <li>Electronics Laboratory currently not available</li></ul>`);
    if (value.endsWith("/gpu-cluster")) return html(`<h1>GPU Cluster</h1>
      <p>The proposed GPU cluster will open after procurement and provide computing access.</p>`);
    if (value.endsWith("/high-performance-computing")) return html(`<h1>High Performance Computing Laboratory</h1>
      <p>The laboratory provides a cluster with 16 compute nodes.</p>
      <p>One Nvidia GPU is installed in the front-end server.</p>`);
    if (value === park + "/en") return html(`<h1>Research Park</h1>
      <p>The university operates its research park on campus and hosts research and development.</p>`);
    return new Response(null, {status:404});
  });
  assert.equal(result.sources.some(source=>source.specialty || source.id==="park" && source.verified), false);
});
