import { ensure, minute } from "../timetable/clock.js";
import { places } from "../timetable/service.js";
export function request(raw) {
  ensure(
    Object.hasOwn(places, raw.from) && raw.from !== "airport",
    "出发点无效",
  );
  const ready = minute(raw.ready, "出发");
  const cutoff = minute(
    raw.cutoff,
    "截止",
    ready + 1,
    Math.min(2879, ready + 360),
  );
  return {
    from: raw.from,
    ready,
    cutoff,
    buffer: minute(raw.buffer, "换乘时间", 1, 45),
    changes: minute(raw.changes, "换乘上限", 0, 3),
  };
}
export function summarize(query, legs) {
  const first = legs[0],
    last = legs.at(-1);
  ensure(
    first.from === query.from && last.to === "airport",
    "行程端点无效",
  );
  const rides = [];
  for (const leg of legs) {
    const prev = rides.at(-1);
    if (prev?.id === leg.id) {
      ensure(
        prev.end + 1 === leg.seq && prev.to === leg.from,
        "同车段不连续",
      );
      prev.end = leg.seq;
      prev.arrive = leg.arrive;
      prev.to = leg.to;
      prev.lag += leg.extra;
      prev.roads.push(leg.road);
    } else {
      rides.push({
        id: leg.id,
        line: leg.line,
        from: leg.from,
        to: leg.to,
        depart: leg.depart,
        arrive: leg.arrive,
        start: leg.seq,
        end: leg.seq,
        lag: leg.extra,
        roads: [leg.road],
        wait: leg.depart - (prev?.arrive ?? query.ready),
      });
    }
  }
  const key = rides
    .map((r) => r.id + ":" + r.start + "-" + r.end)
    .join("/");
  return {
    key,
    depart: first.depart,
    arrive: last.arrive,
    slack: query.cutoff - last.arrive,
    changes: rides.length - 1,
    rides,
  };
}
export function inspect(query, graph, journey) {
  const legs = [];
  const conflicts = [];
  for (const ride of journey.rides) {
    const service = graph.services.get(ride.id);
    ensure(
      service &&
        service[ride.start] &&
        service[ride.end] &&
        ride.start <= ride.end,
      "原班次不存在",
    );
    const chunk = service.slice(ride.start, ride.end + 1);
    const last = legs.at(-1);
    const enter = chunk[0];
    ensure(!last || enter.from === last.to, "换乘站不一致");
    const earliest = last
      ? last.arrive + query.buffer
      : query.ready;
    if (enter.depart < earliest)
      conflicts.push({
        reason: last ? "换乘不足" : "已错过首车",
        at: enter.from,
        missing: earliest - enter.depart,
      });
    legs.push(...chunk);
  }
  const current = summarize(query, legs);
  if (current.slack < 0)
    conflicts.push({
      reason: "晚于截止",
      at: "airport",
      missing: -current.slack,
    });
  if (current.changes > query.changes)
    conflicts.push({
      reason: "换乘超限",
      at: query.from,
      missing: current.changes - query.changes,
    });
  return { current, conflicts, ok: conflicts.length === 0 };
}
