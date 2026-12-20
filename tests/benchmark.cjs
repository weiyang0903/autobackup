// Run in a separate process. All files, cookies and records are synthetic.
const fs = require("node:fs");
const path = require("node:path");
const { route, request } = require("./fixture.cjs");
const { GET } = route("history");
const example = fs.readFileSync(path.join(__dirname, "../data/history.json.example"), "utf8");
const rows = JSON.parse(example);

async function benchmark(count) {
  const items = Array.from({ length: count }, (_, i) => ({ ...rows[i % rows.length], id: "b_" + i }));
  fs.writeFileSync("data/history.json", JSON.stringify(items, null, 2));
  const first = request("history");
  const begin = performance.now();
  const initial = await GET(first);
  const full = await initial.arrayBuffer();
  const initialMs = performance.now() - begin;
  if (JSON.parse(Buffer.from(full)).history.length !== count) throw new Error("Incomplete initial response");
  const etag = initial.headers.get("etag");
  const timings = [];
  let status, bytes;
  for (let i = 0; i < 24; i++) {
    const req = request("history", "GET", undefined, undefined, etag ? { "If-None-Match": etag } : {});
    const start = performance.now();
    const response = await GET(req);
    bytes = (await response.arrayBuffer()).byteLength;
    status = response.status;
    if (status !== (etag ? 304 : 200)) throw new Error("Unexpected status " + status);
    if (i >= 3) timings.push(performance.now() - start);
  }
  timings.sort((a, b) => a - b);
  console.log({ count, initialMs, status, bytes, medianMs: timings[10], p95Ms: timings[19] });
}
(async () => {
  for (const count of [100, 10000, 50000]) await benchmark(count);
})();
