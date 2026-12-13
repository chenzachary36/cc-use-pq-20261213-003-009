import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
export function preview(out = "site", report = () => {}) {
  const stats = JSON.parse(readFileSync(out + "/stats.json"));
  const payloads = new Map();
  for (const file of Object.keys(stats)) {
    payloads.set(file, {
      raw: readFileSync(out + file),
      zip: readFileSync(out + file + ".gz"),
    });
  }
  return createServer((req, res) => {
    const path = req.url === "/" ? "/board/index.html" : req.url;
    if (req.method !== "GET" || !payloads.has(path)) {
      res.writeHead(404);
      return res.end();
    }
    const stat = stats[path];
    const zip = /\bgzip\b/.test(
      req.headers["accept-encoding"] ?? "",
    );
    const etag = '"' + stat.etag + (zip ? "z" : "i") + '"';
    res.setHeader("Vary", "Accept-Encoding");
    res.setHeader("ETag", etag);
    res.setHeader("Cache-Control", "no-cache");
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304);
      report({ path, status: 304, bytes: 0 });
      return res.end();
    }
    if (zip) res.setHeader("Content-Encoding", "gzip");
    const data = payloads.get(path)[zip ? "zip" : "raw"];
    res.setHeader("Content-Type", stat.type + ";charset=utf-8");
    res.setHeader("Content-Length", data.length);
    report({ path, status: 200, bytes: data.length, zip });
    res.end(data);
  });
}
if (process.argv[1] === resolve("preview.js"))
  preview().listen(4300, "127.0.0.1", () =>
    console.log("http://127.0.0.1:4300"),
  );
