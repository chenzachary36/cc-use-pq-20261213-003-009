import test from "node:test";
import assert from "node:assert/strict";
import { Notebook, pin, recheck } from "../journey/selection.js";
import { validateSaved } from "../journey/restore.js";
import { answer } from "../journey/engine.js";
import { network } from "../timetable/service.js";
import { adjust } from "../timetable/incident.js";
const query = {
  from: "old",
  ready: 420,
  cutoff: 495,
  changes: 2,
  buffer: 6,
};
const incident = {
  id: "X",
  road: "bridge",
  start: 420,
  end: 480,
  extra: 55,
};
const normal = adjust(network(), []);
const input = { query, events: [], groups: [] };
const first = answer(input).options[0];
const group = pin(query, first, normal, " 早航 ");
function storage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key),
    setItem: (key, value) => map.set(key, value),
  };
}
test("原班次受阻后另选，再撤回路况也不还原旧选择", () => {
  const saved = storage();
  const book = new Notebook(saved);
  assert.equal(group.name, "早航");
  book.save(0, group);
  const latest = book.update(1, (state) =>
    state.events.push(incident),
  );
  const response = answer({ ...latest, query });
  assert.equal(response.options.length, 2);
  const current = response.groups[0];
  assert.equal(current.status, "需改乘");
  assert.equal(current.original.arrive, 456);
  assert.equal(current.current.arrive, 511);
  assert.equal(current.conflicts[0].missing, 16);
  assert.equal(response.options[0].arrive, 472);
  const replacement = pin(
    query,
    response.options[0],
    adjust(network(), latest.events),
    "早航",
  );
  book.save(2, replacement, true);
  book.update(3, (state) => {
    state.events = [];
  });
  const restored = new Notebook(saved);
  const after = answer({ ...restored.data(), query }).groups[0];
  assert.equal(after.original.arrive, 472);
  assert.equal(after.current.arrive, 472);
  assert.equal(after.original.key, "L2-424:0-2");
  assert.equal(after.status, "仍可乘");
  assert.equal(restored.data().version, 4);
});
test("同行组不随当前查询变换出发地和留时", () => {
  const input = {
    from: "east",
    ready: 402,
    cutoff: 450,
    changes: 0,
    buffer: 15,
  };
  const result = answer({
    query: input,
    groups: [group],
    events: [{ ...incident, extra: 20 }],
  });
  assert.equal(result.groups[0].status, "变时可乘");
  assert.deepEqual(result.groups[0].query, query);
  assert.equal(result.groups[0].current.arrive, 476);
  assert.equal(result.query.from, "east");
  for (const option of result.options)
    assert.equal(option.changes, 0);
});
test("同名不得隐式覆盖，本地过期页不得移除新选项", () => {
  const state = storage();
  const left = new Notebook(state);
  const right = new Notebook(state);
  const view = right.data();
  left.save(0, group);
  assert.throws(
    () => right.remove(view.version, "早航"),
    /已变化/,
  );
  assert.throws(() => left.save(1, group), /同名/);
  assert.throws(
    () => left.save(1, { ...group, name: "晚航" }, true),
    /不存在/,
  );
  assert.throws(() => left.remove(1, "无"), /没有此组/);
  const empty = left.remove(1, "早航");
  assert.equal(empty.groups.length, 0);
  assert.equal(right.data().version, 2);
});
test("存储失败不使旧行程消失", () => {
  const disk = storage();
  const book = new Notebook(disk);
  book.save(0, group);
  disk.setItem = () => {
    throw Error("空间已满");
  };
  assert.throws(() => book.remove(1, "早航"), /已满/);
  assert.equal(book.data().groups[0].original.key, first.key);
  assert.equal(book.data().version, 1);
});
test("不接纳已晚点错过截止的旧班次", () => {
  const changed = adjust(network(), [incident]);
  assert.throws(
    () => pin(query, first, changed, "临时"),
    /不可用/,
  );
  assert.throws(() => pin(query, first, normal, "   "), /名称/);
  const result = recheck(group, changed);
  assert.equal(result.changed, true);
  assert.equal(result.ok, false);
  assert.equal(result.status, "需改乘");
  assert.equal(recheck(group, normal).changed, false);
});
test("恢复时拒绝缺段、重复和非法时刻", () => {
  const entry = () =>
    structuredClone({ version: 3, groups: [group], events: [] });
  const same = entry();
  same.groups.push(group);
  assert.throws(() => validateSaved(same), /组名/);
  const invalid = entry();
  invalid.groups[0].original.rides[1].depart = 401;
  assert.throws(() => validateSaved(invalid), /时刻/);
  const gone = entry();
  gone.groups[0].original.rides = [];
  assert.throws(() => validateSaved(gone), /段数/);
  const terminal = entry();
  terminal.groups[0].original.arrive = 123;
  assert.throws(() => validateSaved(terminal), /目的地/);
  const copy = entry();
  assert.deepEqual(validateSaved(copy), copy);
});
test('两条路况先后加入再撤回，不累计旧延误', () => {
  const book = new Notebook(storage())
  book.save(0, group)
  const feeder = {
    id: 'F',
    road: 'feeder',
    start: 500,
    end: 503,
    extra: 5,
  }
  function apply(version, events) {
    const snapshot = book.update(version, state => {
      state.events = events
    })
    return answer({ ...snapshot, query }).groups[0]
  }
  const both = apply(1, [incident, feeder])
  assert.equal(both.current.arrive, 516)
  const single = apply(2, [feeder])
  assert.equal(single.current.arrive, 456)
  assert.equal(single.status, '仍可乘')
  const again = apply(3, [feeder, incident])
  assert.deepEqual(again.current, both.current)
  assert.deepEqual(again.original, first)
  assert.equal(book.data().version, 4)
})
