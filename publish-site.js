import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { extname, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
export function build(dest = "site") {
  const stats = {};
  for (const dir of [
    "board",
    "journey",
    "timetable",
    "connection",
  ]) {
    mkdirSync(dest + "/" + dir, { recursive: true });
    for (const name of readdirSync(dir)) {
      const file = dir + "/" + name;
      const kind = extname(name);
      if (![".js", ".css", ".html"].includes(kind)) continue;
      if (kind === ".js")
        execFileSync(process.execPath, ["--check", file]);
      const buffer = readFileSync(file);
      const zip = gzipSync(buffer, { level: 9 });
      const etag = createHash("sha256").update(zip).digest("hex");
      writeFileSync(dest + "/" + file + ".gz", zip);
      writeFileSync(dest + "/" + file, buffer);
      stats["/" + file] = {
        type: {
          ".js": "text/javascript",
          ".css": "text/css",
          ".html": "text/html",
        }[kind],
        bytes: buffer.length,
        gzip: zip.length,
        etag,
      };
    }
  }
  writeFileSync(
    dest + "/stats.json",
    JSON.stringify(stats, null, 2),
  );
  return stats;
}
if (process.argv[1] === resolve("publish-site.js"))
  console.table(build());
