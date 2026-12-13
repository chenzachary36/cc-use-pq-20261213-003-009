import test from "node:test";
import assert from "node:assert/strict";
import { adjust } from "../timetable/incident.js";
import { network } from "../timetable/service.js";
import { find } from "../connection/frontier.js";
import { inspect } from "../connection/query.js";
function enumerate(graph, query) {
  const all = [];
  function walk(stop, time, depart, used, prior) {
    for (const leg of graph.nodes.get(stop) ?? []) {
      if (leg.depart < time || leg.id === prior) continue;
      if (leg.depart > query.cutoff) break;
      const leave = depart ?? leg.depart;
      for (const step of graph.services
        .get(leg.id)
        .slice(leg.seq)) {
        if (step.arrive > query.cutoff) break;
        if (step.to === "airport")
          all.push([leave, step.arrive, used]);
        else if (used < query.changes)
          walk(
            step.to,
            step.arrive + query.buffer,
            leave,
            used + 1,
            step.id,
          );
      }
    }
  }
  walk(query.from, query.ready, null, 0, null);
  const efficient = all.filter(
    ([d, a, c]) =>
      !all.some(
        ([x, y, z]) =>
          x >= d && y <= a && z <= c && (x > d || y < a || z < c),
      ),
  );
  return [...new Set(efficient.map((x) => x.join(",")))].sort();
}
test("对短窗口枚举可乘组合，逐项核对没有遗漏或多报", () => {
  const scenarios = [
    [],
    [{ id: "u", road: "urban", start: 390, end: 490, extra: 8 }],
    [
      {
        id: "b",
        road: "bridge",
        start: 406,
        end: 430,
        extra: 12,
      },
      { id: "f", road: "feeder", start: 432, end: 460, extra: 8 },
    ],
  ];
  for (const events of scenarios) {
    const graph = adjust(network(), events);
    for (const from of ["old", "campus", "north", "east"]) {
      for (const changes of [0, 1, 2]) {
        for (const buffer of [1, 9]) {
          const query = {
            from,
            changes,
            buffer,
            ready: 401,
            cutoff: 474,
          };
          const expected = enumerate(graph, query);
          const { result } = find(graph, query);
          const actual = result
            .map((p) => [p.depart, p.arrive, p.changes].join(","))
            .sort();
          assert.deepEqual(
            actual,
            expected,
            JSON.stringify({ events, query }),
          );
          for (const plan of result) {
            const checked = inspect(query, graph, plan);
            assert.ok(checked.ok);
            assert.equal(checked.current.key, plan.key);
          }
        }
      }
    }
  }
});
