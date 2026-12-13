import { validateSaved } from "./restore.js";
import { ensure } from "../timetable/clock.js";
import { request, inspect } from "../connection/query.js";
export function pin(query, option, graph, name) {
  ensure(
    typeof name === "string" && name.trim() && name.length <= 32,
    "请填写同行组名称",
  );
  const checked = inspect(request(query), graph, option);
  ensure(checked.ok, "当前班次已不可用");
  return {
    name: name.trim(),
    query: request(query),
    original: checked.current,
  };
}
export function recheck(saved, graph) {
  const report = inspect(saved.query, graph, saved.original);
  const changed = saved.original.rides.some((r, i) => {
    const now = report.current.rides[i];
    return r.depart !== now.depart || r.arrive !== now.arrive;
  });
  return {
    ...report,
    changed,
    status: !report.ok
      ? "需改乘"
      : changed
        ? "变时可乘"
        : "仍可乘",
  };
}
export class Notebook {
  constructor(storage) {
    this.storage = storage;
    this.key = "airlink-v1";
  }
  data() {
    const raw = this.storage.getItem(this.key);
    const state = raw
      ? JSON.parse(raw)
      : { version: 0, groups: [], events: [] };
    ensure(
      Number.isInteger(state.version) &&
        Array.isArray(state.events) &&
        Array.isArray(state.groups),
      "本机记录无效",
    );
    return validateSaved(state);
  }
  update(expected, edit) {
    const snapshot = this.data();
    ensure(snapshot.version === expected, "记录已变化，请刷新");
    edit(snapshot);
    validateSaved(snapshot);
    snapshot.version++;
    this.storage.setItem(this.key, JSON.stringify(snapshot));
    return snapshot;
  }
  save(version, group, replace = false) {
    return this.update(version, (state) => {
      const i = state.groups.findIndex(
        (g) => g.name === group.name,
      );
      if (replace) {
        ensure(i >= 0, "同行组不存在");
        state.groups[i] = group;
      } else {
        ensure(i < 0, "已有同名组");
        ensure(state.groups.length < 30, "最多保留三十组");
        state.groups.push(group);
      }
    });
  }
  remove(version, name) {
    return this.update(version, (state) => {
      const i = state.groups.findIndex((g) => g.name === name);
      ensure(i >= 0, "没有此组");
      state.groups.splice(i, 1);
    });
  }
}
