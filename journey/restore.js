import { request } from "../connection/query.js";
import { ensure, minute } from "../timetable/clock.js";
import { notices } from "../timetable/incident.js";
export function validateSaved(state) {
  minute(state.version, "版本", 0, Number.MAX_SAFE_INTEGER);
  ensure(
    Array.isArray(state.groups) && state.groups.length <= 30,
    "同行组记录异常",
  );
  const names = new Set();
  for (const group of state.groups) {
    ensure(
      typeof group.name === "string" &&
        group.name.trim() &&
        group.name.length <= 32 &&
        !names.has(group.name),
      "组名重复或无效",
    );
    names.add(group.name);
    const query = request(group.query);
    const rides = group.original.rides;
    ensure(
      Array.isArray(rides) &&
        rides.length > 0 &&
        rides.length <= query.changes + 1,
      "选乘段数异常",
    );
    let at = query.from;
    let earliest = query.ready;
    for (const ride of rides) {
      ensure(
        ride.from === at &&
          ride.depart >= earliest &&
          ride.arrive > ride.depart,
        "选乘时刻不连贯",
      );
      ensure(
        Number.isInteger(ride.start) &&
          Number.isInteger(ride.end) &&
          ride.start >= 0 &&
          ride.end >= ride.start,
        "乘车段号无效",
      );
      minute(ride.arrive, "班次抵达", 0, query.cutoff);
      at = ride.to;
      earliest = ride.arrive + query.buffer;
    }
    ensure(
      at === "airport" &&
        rides.at(-1).arrive === group.original.arrive,
      "保存目的地无效",
    );
  }
  notices(state.events);
  return state;
}
