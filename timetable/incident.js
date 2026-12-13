import { ensure, minute } from "./clock.js";
import { corridors } from "./service.js";
export function notices(events) {
  ensure(
    Array.isArray(events) && events.length <= 24,
    "最多同时对照二十四个事件",
  );
  const keys = new Set();
  return events.map((e) => {
    ensure(
      typeof e.id === "string" &&
        e.id.length > 0 &&
        !keys.has(e.id),
      "事件编号重复",
    );
    keys.add(e.id);
    ensure(Object.hasOwn(corridors, e.road), "通道未知");
    const start = minute(e.start, "开始");
    const end = minute(e.end, "结束", start + 1, 2880);
    const extra = minute(e.extra, "延误", 1, 180);
    return { id: e.id, road: e.road, start, end, extra };
  });
}
export function adjust(trips, events) {
  const active = notices(events);
  const services = new Map();
  const nodes = new Map();
  const impacts = new Map(active.map((e) => [e.id, 0]));
  for (const { id, segments } of trips) {
    let lag = 0;
    const legs = [];
    for (const item of segments) {
      const depart = item.depart + lag;
      const hits = active.filter(
        (e) =>
          e.road === item.road &&
          e.start <= depart &&
          depart < e.end,
      );
      const extra = hits.reduce(
        (n, e) => Math.max(n, e.extra),
        0,
      );
      for (const event of hits)
        impacts.set(event.id, impacts.get(event.id) + 1);
      lag += extra;
      const leg = {
        ...item,
        scheduled: item.depart,
        depart,
        arrive: item.arrive + lag,
        extra,
        events: hits.map((e) => e.id),
      };
      legs.push(leg);
      if (!nodes.has(item.from)) nodes.set(item.from, []);
      nodes.get(item.from).push(leg);
    }
    services.set(id, legs);
  }
  for (const values of nodes.values())
    values.sort(
      (a, b) => a.depart - b.depart || a.id.localeCompare(b.id),
    );
  return {
    services,
    nodes,
    impacts: Object.fromEntries(impacts),
  };
}
