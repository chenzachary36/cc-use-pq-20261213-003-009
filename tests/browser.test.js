import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { preview } from "../preview.js";
import { build } from "../publish-site.js";
import { launch, run, resourceWindow } from "../lab.js";
function output(t) {
  const dir = mkdtempSync(join(tmpdir(), "airlink-"));
  t.after(() => rmSync(dir, { recursive: true }));
  build(dir);
  return dir;
}
test("跨江延误后改乘，再回看和跨午夜查询", async (t) => {
  const site = output(t);
  const browser = await launch();
  try {
    const stages = await run(browser, site);
    assert.equal(stages.length, 7);
    assert.equal(stages[0].choices.length, 6);
    assert.equal(stages[2].choices.length, 2);
    assert.match(stages[3].details, /无法兑现 4 种/);
    assert.match(stages[4].details, /早航 · 仍可乘/);
    assert.ok(
      stages.at(-1).choices.some((t) => t.includes("次日")),
    );
    assert.equal(stages.at(-1).bytes, 0);
  } finally {
    await browser.close();
  }
});
test("脚本计入工作线程，缓存协商不可再收正文", async (t) => {
  const log = [];
  const server = preview(output(t), (x) => log.push(x)).listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const root = "http://127.0.0.1:" + server.address().port;
  const first = await fetch(root + "/journey/worker.js");
  const source = await first.text();
  assert.match(source, /postMessage/);
  assert.equal(first.headers.get("content-encoding"), "gzip");
  const tag = first.headers.get("etag");
  const next = await fetch(root + "/journey/worker.js", {
    headers: { "If-None-Match": tag },
  });
  assert.equal(next.status, 304);
  assert.equal(await next.text(), "");
  const report = resourceWindow(log, 0);
  assert.equal(
    report.bytes,
    Number(first.headers.get("content-length")),
  );
  assert.equal(report.workerBytes, report.bytes);
  assert.equal(resourceWindow(log, 1).bytes, 0);
  const missing = await fetch(root + "/lab.js");
  assert.equal(missing.status, 404);
  const raw = await fetch(root + "/journey/worker.js", {
    headers: {
      "Accept-Encoding": "identity",
      "If-None-Match": tag,
    },
  });
  assert.equal(raw.status, 200);
  assert.notEqual(raw.headers.get("etag"), tag);
  assert.equal(await raw.text(), source);
  assert.throws(() => resourceWindow(log, 2));
});
