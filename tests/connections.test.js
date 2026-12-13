import test from "node:test";
import assert from "node:assert/strict";
import { network, validate } from "../timetable/service.js";
import { format, parse } from "../timetable/clock.js";
import { adjust, notices } from "../timetable/incident.js";
import { request, inspect } from "../connection/query.js";
import { find, dominates } from "../connection/frontier.js";
import { contrast } from "../connection/compare.js";
const all = validate(network());
const normal = adjust(all, []);
const early = request({
  from: "old",
  ready: 420,
  cutoff: 495,
  changes: 2,
  buffer: 6,
});
const delay = {
  id: "D",
  road: "bridge",
  start: 420,
  end: 480,
  extra: 20,
};
test("按服务日区分跨午夜时刻", () => {
  assert.equal(parse("00:04", 1), 1444);
  assert.equal(format(1444), "次日 00:04");
  assert.equal(format(1439), "23:59");
  assert.equal(format(2880), "第三日 00:00");
  assert.throws(() => parse("19:60"), /格式/);
  assert.throws(() => parse("24:00"), /格式/);
  assert.throws(() => parse("1:01"), /格式/);
  assert.throws(() => parse("01:00", 2), /日期/);
  assert.throws(() => format(-1), /时间/);
});
test("班号、换站、时间顺序完整", () => {
  assert.equal(all.length, 1107);
  const first = structuredClone(all[0]);
  assert.throws(() => validate([first, first]), /重复/);
  first.segments[1].from = "north";
  assert.throws(() => validate([first]), /断裂/);
  first.segments[1].from = "south";
  first.segments[0].arrive = first.segments[1].depart + 1;
  assert.throws(() => validate([first]), /断裂/);
  assert.ok(normal.services.has("W6-1455"));
});
test("同通道重叠取最大延误，不同路段按实际进入时间响应", () => {
  const feeder = {
    id: "F",
    road: "feeder",
    start: 466,
    end: 469,
    extra: 8,
  };
  const overlap = { ...delay, id: "B", extra: 11 };
  const graph = adjust(all, [delay, overlap, feeder]);
  const legs = graph.services.get("K1-441");
  assert.equal(legs[0].depart, 441);
  assert.equal(legs[0].arrive, 466);
  assert.deepEqual(legs[0].events, ["D", "B"]);
  assert.equal(legs[1].depart, 466);
  assert.equal(legs[1].arrive, 484);
  assert.deepEqual(legs[1].events, ["F"]);
  assert.equal(normal.services.get("K1-441")[1].depart, 446);
  assert.equal(graph.impacts.D, graph.impacts.B);
  assert.ok(graph.impacts.F > 0);
});
test("路况按左闭右开生效，空窗口拒绝", () => {
  const at = (start) =>
    adjust(all, [
      { ...delay, start, end: start + 1 },
    ]).services.get("K1-441")[0];
  assert.equal(at(441).extra, 20);
  assert.equal(at(440).extra, 0);
  assert.equal(at(442).extra, 0);
  assert.throws(() => notices([delay, delay]), /重复/);
  assert.throws(
    () => notices([{ ...delay, start: 480 }]),
    /结束/,
  );
  assert.throws(() => notices([{ ...delay, extra: 0 }]), /延误/);
  assert.throws(
    () => notices([{ ...delay, road: "void" }]),
    /通道/,
  );
});
test("出发地、留时、出发和截止时间同时校验", () => {
  assert.throws(
    () => request({ ...early, from: "airport" }),
    /出发点/,
  );
  assert.throws(
    () => request({ ...early, from: "constructor" }),
    /出发点/,
  );
  assert.throws(
    () => request({ ...early, changes: -1 }),
    /换乘上限/,
  );
  assert.throws(
    () => request({ ...early, buffer: 0 }),
    /换乘时间/,
  );
  assert.throws(() => request({ ...early, cutoff: 420 }), /截止/);
  assert.throws(() => request({ ...early, cutoff: 781 }), /截止/);
  assert.equal(request({ ...early, cutoff: 780 }).cutoff, 780);
});
test("同一班留车不算换乘，刚好截止可以抵达", () => {
  const query = { ...early, changes: 0, cutoff: 472 };
  const { result } = find(normal, query);
  assert.equal(result.length, 1);
  assert.equal(result[0].rides.length, 1);
  assert.equal(result[0].rides[0].end, 2);
  assert.equal(result[0].key, "L2-424:0-2");
  assert.equal(result[0].slack, 0);
  assert.deepEqual(
    find(normal, { ...query, cutoff: 471 }).result,
    [],
  );
});
test("首段晚点使衔接失效，即使末车按时也不能乘", () => {
  const first = find(normal, early).result[0];
  const slowdown = { ...delay, road: "urban", extra: 4 };
  const graph = adjust(all, [slowdown]);
  const report = inspect(early, graph, first);
  assert.equal(report.current.arrive, 456);
  assert.equal(report.ok, false);
  assert.equal(report.conflicts.length, 1);
  assert.equal(report.conflicts[0].missing, 1);
  assert.equal(report.conflicts[0].at, "north");
  assert.equal(report.conflicts[0].reason, "换乘不足");
  const exact = adjust(all, [{ ...slowdown, extra: 3 }]);
  assert.equal(inspect(early, exact, first).ok, true);
});
test("跨午夜结果满足出发和到达约束", () => {
  const query = { ...early, ready: 1390, cutoff: 1515 };
  const { result } = find(normal, query);
  assert.ok(result.length > 0);
  assert.ok(result.some((item) => item.arrive >= 1440));
  for (const path of result) {
    assert.ok(path.depart >= 1390);
    assert.ok(path.arrive <= 1515);
    assert.ok(inspect(query, normal, path).ok);
  }
});
test("早到、晚出发、少换乘各自影响候选", () => {
  const { result } = find(normal, early);
  assert.equal(result.length, 6);
  assert.equal(result[0].arrive, 456);
  assert.equal(result[0].rides[1].wait, 9);
  assert.ok(result.some((x) => x.changes === 0));
  for (const a of result) {
    for (const b of result) {
      if (a !== b) assert.equal(dominates(a, b), false);
    }
  }
});
test("对照区分时刻变化、可替代和确实无法兑现", () => {
  const late = contrast(adjust(all, [delay]), normal, early);
  assert.equal(late.affected, 4);
  assert.equal(late.missed, 2);
  assert.equal(late.changes[0].alternative.key, "L2-424:0-2");
  assert.equal(late.changes[0].delta, 20);
  assert.equal(late.changes[0].conflicts.length, 0);
  const severe = contrast(
    adjust(all, [{ ...delay, extra: 55 }]),
    normal,
    early,
  );
  assert.equal(severe.missed, 4);
  assert.equal(severe.changes[0].alternative, null);
  assert.equal(severe.changes[0].conflicts[0].missing, 16);
  assert.equal(severe.changes[0].margins[1].margin, 3);
});
