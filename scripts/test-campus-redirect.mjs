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

test("reaches campus evidence through Dutch navigation and the English language landing page", async () => {
  const campus = "https://innovationcampus.org";
  const pages = new Map([
    [bare + "/", `<a href="/en">English</a><a href="/onderwijs">Onderwijs</a>
      <a href="/onderzoek">Onderzoek</a><a href="/2026/robotics-laboratory">New Robotics Laboratory</a>
      <a href="/stories/articles/chemistry-lab">Chemistry laboratory profile</a>`],
    [bare + "/en", '<a href="/en/research-support">Research support</a>'],
    [bare + "/en/research-support", '<a href="/en/research-support/computing">High-performance computing</a>'],
    [bare + "/en/research-support/computing", `<h1>High-performance computing</h1>
      <p>Our supercomputer gives researchers access to a cluster with 46 compute nodes.</p>
      <p>18 new GPU nodes were added and commissioned for this cluster.</p>`],
    [bare + "/onderwijs", '<a href="/onderwijs/praktische-zaken">Praktische zaken</a>'],
    [bare + "/onderwijs/praktische-zaken", `<h1>Praktische zaken</h1>
      <a href="/onderwijs/housing-service">Housing Service</a><a href="/sportvoorzieningen">Sportvoorzieningen</a>
      <a href="/referrals/housing-service">Housing Service referrals</a>`],
    [bare + "/onderwijs/housing-service", `<h1>Housing Service</h1>
      <p>We collaborate with local housing providers to provide a fixed number of reserved rooms for first-year students.</p>`],
    [bare + "/referrals/housing-service", `<h1>Housing Service</h1>
      <p>We have no collaboration with these organisations. They can set aside reserved rooms for students.</p>`],
    [bare + "/sportvoorzieningen", `<h1>Sportvoorzieningen</h1>
      <p>De sportvoorzieningen voor studenten bieden tennisbanen, een sporthal en een fitnessruimte op de campus.</p>`],
    [bare + "/onderzoek", `<a href="/onderzoek/onderzoeksfaciliteiten">Onderzoeksfaciliteiten</a>
      <a href="${campus}/">University Campus</a>`],
    [bare + "/onderzoek/onderzoeksfaciliteiten", `<h1>Onderzoeksfaciliteiten</h1>
      <p>Onderzoekers kunnen gebruikmaken van testopstellingen en apparatuur in de onderzoeksfaciliteiten.</p>
      <ul><li>Mobile Robotics Laboratory</li><li>Chip Fabrication Cleanroom</li><li>Reactor Instituut</li></ul>`],
    [campus + "/", `<h1>University Campus</h1><p>The campus ecosystem has dedicated field labs.</p>
      <p>There are 60 companies based on campus.</p><a href="${bare}/">University</a>`],
  ]);
  const visited = [];
  const result = await campusSources("example.edu", async value => {
    visited.push(value);
    if (value.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /");
    return pages.has(value) ? html(pages.get(value)) : new Response(null, {status:404});
  });
  assert.ok(!visited.some(url => url.includes("/2026/") || url.includes("/stories/")));
  assert.deepEqual(result.sources.filter(source=>source.specialty).map(({specialty})=>specialty).sort(),
    ["chip", "gpu", "nuclear", "robotics"]);
  for (const id of ["sports", "labs", "park"]) assert.ok(result.sources.some(source=>source.id===id && source.verified));
  assert.equal(result.sources.find(source=>source.id==="housing" && source.verified)?.url, bare + "/onderwijs/housing-service");
});

test("recognizes actual sport facilities, a founder fellowship, and an operating lab from independent institution routes", async () => {
  const pages = new Map([
    ["/", `<a href="/sport">Sport</a><a href="/accommodation">Accommodation</a><a href="/innovation/startup/funding-directory">Startup Funding Directory</a>
      <a href="/innovation/startup/pioneer-fellowship">Pioneer Fellowship</a>
      <a href="/research-facilities">Research facilities</a>`],
    ["/sport", `<h1>Elite sports</h1>
      <p>Studenten krijgen toegang tot alle sportfaciliteiten, inclusief het gebruik van de fitness.</p>`],
    ["/accommodation", `<h1>Accommodation</h1><p>Accommodation is guaranteed for three years for individual students.</p>
      <p>This accommodation will be in College property under a university arrangement.</p>`],
    ["/innovation/startup/funding-directory", `<h1>External Funding Directory for Startups</h1>
      <p>Founders can receive a grant by consulting this external program.</p>`],
    ["/innovation/startup/pioneer-fellowship", `<h1>Pioneer Fellowship</h1>
      <p>This program supports entrepreneurs in developing scalable startups.</p>
      <p>As a fellow, you receive a fellowship and a project budget.</p>`],
    ["/research-facilities", `<h1>Research Facilities</h1><ul><li>Mobile Robotics Laboratory</li></ul>`],
  ]);
  const result = await campusSources("example.edu", async value => {
    const {pathname} = new URL(value);
    if (pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
    return pages.has(pathname) ? html(pages.get(pathname)) : new Response(null, {status:404});
  });
  const verified = result.sources.filter(source=>source.verified);
  assert.equal(verified.find(source=>source.id==="sports")?.url, bare + "/sport");
  assert.equal(verified.find(source=>source.id==="housing")?.url, bare + "/accommodation");
  assert.equal(verified.find(source=>source.id==="fund")?.url, bare + "/innovation/startup/pioneer-fellowship");
  assert.equal(verified.find(source=>source.id==="labs")?.url, bare + "/research-facilities");
  assert.ok(verified.some(source=>source.specialty==="robotics"));
});

test("uses primary link seeds only after the official domain and robots rules permit them", async () => {
  const visited = [];
  const result = await campusSources("example.edu", async value => {
    visited.push(value);
    const {pathname} = new URL(value);
    if (pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /private");
    if (pathname === "/") return html("<h1>University home</h1>");
    if (pathname === "/visit") return html(`<h1>Sport at Example</h1>
      <p>The university sport centre offers a swimming pool and an indoor athletics track.</p>`);
    return new Response(null, {status:404});
  }, [bare + "/visit", bare + "/private", "https://unrelated.edu/facilities", `${bare.replace("https:", "http:")}/elsewhere`]);
  assert.ok(result.sources.some(source=>source.id==="sports" && source.verified && source.url===bare+"/visit"));
  assert.ok(visited.every(url=>url.startsWith(bare+"/") && !/private|elsewhere/.test(url)));
});

test("accepts an institution-operated GPU cluster and deployed hardware in an official facility listing", async () => {
  const cases = [
    "<h1>High performance computing</h1><p>The faculty’s own GPU cluster is listed with shared external services.</p>",
    "<h1>Facilities</h1><p>Our cluster features research computing.</p><ul><li>A heterogeneous cluster, featuring 40 GPUs and 128 TiB RAM.</li></ul>"
  ];
  for (const page of cases) {
    const result = await campusSources("example.edu", async value => {
      const {pathname} = new URL(value);
      if (pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
      if (pathname === "/") return html("<h1>University home</h1>");
      if (pathname === "/facility") return html(page);
      return new Response(null, {status:404});
    }, [bare + "/facility"]);
    assert.ok(result.sources.some(source => source.specialty === "gpu" && source.verified));
  }
});

test("allows a larger bounded response for a prevalidated official source", async () => {
  async function fetcher(url) {
    const {pathname} = new URL(url);
    if (pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
    if (pathname === "/") return html('<a href="/high-performance-computing">Research computing</a>');
    if (pathname === "/high-performance-computing") return html(`<h1>High performance computing</h1>
      <p>The faculty's own GPU cluster is available.</p><script>${"x".repeat(700_000)}</script>`);
    return new Response(null, {status:404});
  }
  const ordinary = await campusSources("example.edu", fetcher);
  const sourced = await campusSources("example.edu", fetcher, [bare + "/high-performance-computing"]);
  assert.equal(ordinary.sources.some(source => source.specialty === "gpu"), false);
  assert.ok(sourced.sources.some(source => source.specialty === "gpu" && source.verified));
});
