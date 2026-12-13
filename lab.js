import { once } from "node:events";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { preview } from "./preview.js";
export async function launch() {
  const require = createRequire(
    "/opt/ccusr/browser-runtime/package.json",
  );
  assert.equal(
    require("playwright/package.json").version,
    "1.56.1",
  );
  return require("playwright").chromium.launch();
}
export function resourceWindow(requests, offset) {
  const all = requests
    .slice(offset)
    .filter((x) => x.path.endsWith(".js"));
  const transferred = all.filter((x) => x.status === 200);
  assert.ok(
    transferred.every((item) => item.zip && item.bytes > 0),
  );
  return {
    files: all.map((x) => x.path + " " + x.status),
    bytes: transferred.reduce((sum, item) => sum + item.bytes, 0),
    workerBytes: transferred
      .filter((x) => x.path.startsWith("/journey/"))
      .reduce((sum, item) => sum + item.bytes, 0),
  };
}
async function observe(page) {
  await page.addInitScript(() => {
    window.shifts = [];
    window.tasks = [];
    for (const type of ["layout-shift", "longtask"]) {
      new PerformanceObserver((batch) => {
        for (const record of batch.getEntries()) {
          if (type === "longtask")
            window.tasks.push({
              time: record.startTime,
              duration: record.duration,
            });
          else if (!record.hadRecentInput)
            window.shifts.push({
              time: record.startTime,
              value: record.value,
            });
        }
      }).observe({ type, buffered: true });
    }
  });
}
async function snapshot(page, start) {
  return page.evaluate(async (start) => {
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    );
    return {
      elapsed: performance.now() - start,
      shifts: window.shifts
        .filter((e) => e.time >= start)
        .reduce((n, e) => n + e.value, 0),
      longTasks: window.tasks.filter((e) => e.time >= start),
      status: document.querySelector("[role=status]").textContent,
      choices: [...document.querySelectorAll("summary")].map(
        (el) => el.innerText,
      ),
      details: document.querySelector("#drawer").innerText,
    };
  }, start);
}
export async function run(browser, dir = "site") {
  const requests = [];
  const server = preview(dir, (x) => requests.push(x)).listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const faults = [];
  page.on("pageerror", (e) => faults.push(e.message));
  const stages = [];
  let start = 0,
    offset = 0;
  async function mark() {
    start = await page.evaluate(() => performance.now());
  }
  async function capture(label, limit) {
    const state = await snapshot(page, start);
    const network = resourceWindow(requests, offset);
    assert.ok(
      network.bytes <= limit,
      label + " " + network.bytes + " > " + limit,
    );
    stages.push({ label, ...network, ...state });
    offset = requests.length;
  }
  const click = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .first()
      .click();
  const contains = (value) =>
    page.getByText(value, { exact: false }).first().waitFor();
  const input = (name) => page.locator('[name="' + name + '"]');
  try {
    const dev = await context.newCDPSession(page);
    await dev.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await dev.send("Network.enable");
    await dev.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 30,
      downloadThroughput: 500000,
      uploadThroughput: 120000,
    });
    await observe(page);
    await page.goto("http://127.0.0.1:" + server.address().port);
    await contains("1107 班 · 6 种选择");
    await page.locator("canvas").waitFor();
    await capture("老城早班", 13500);
    assert.ok(stages[0].workerBytes > 0);
    assert.ok(
      !stages[0].files.some(
        (x) =>
          x.includes("groups.js") || x.includes("notices.js"),
      ),
    );
    await mark();
    await page.locator("summary").first().click();
    await page
      .getByPlaceholder("同行组名称")
      .first()
      .fill("早航");
    await click("保存选乘");
    await contains("早航 · 仍可乘");
    await capture("锁定原班次", 2200);
    await mark();
    await click("路况");
    await input("extra").fill("55");
    await click("加入路况");
    await contains("1 组需改乘");
    await page.locator("canvas").waitFor();
    await capture("大桥延误", 2000);
    await mark();
    await click("变时对照");
    await contains("原时刻对照");
    await page.locator("#drawer summary").first().click();
    await contains("晚于截止");
    await capture("变时对照", 3200);
    await mark();
    await click("同行组");
    await contains("早航 · 需改乘");
    await click("比较改乘");
    await contains("L2-424");
    await click("改选");
    await contains("早航 · 仍可乘");
    await capture("改走老通道", 0);
    await mark();
    await click("路况");
    await click("撤回");
    await contains("6 种选择");
    await click("同行组");
    await contains("原定到达 07:52");
    await capture("撤回后核对", 0);
    await mark();
    await input("ready").fill("23:10");
    await input("cutoff").fill("01:15");
    await click("查车");
    await page.locator("summary").first().waitFor();
    await capture("跨日", 0);
    assert.ok(
      stages.at(-1).choices.some((x) => x.includes("次日")),
    );
    assert.deepEqual(faults, []);
    return stages;
  } finally {
    await context.close();
    server.close();
    server.closeAllConnections();
  }
}
if (process.argv[1] === resolve("lab.js")) {
  const browser = await launch();
  try {
    assert.equal(browser.version(), "141.0.7390.37");
    const runs = [];
    for (let trial = 0; trial < 3; trial++) {
      const sample = await run(browser);
      console.log(JSON.stringify(sample));
      runs.push(sample);
    }
    console.table(
      runs[0].map(({ label, bytes }, i) => {
        const times = runs
          .map((r) => r[i].elapsed)
          .sort((a, b) => a - b);
        return {
          label,
          bytes,
          median: times[1],
          max: times.at(-1),
          layout: Math.max(...runs.map((r) => r[i].shifts)),
        };
      }),
    );
  } finally {
    await browser.close();
  }
}
