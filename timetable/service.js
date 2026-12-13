import { ensure, minute } from "./clock.js";
export const places = {
  old: "老城",
  north: "江北客站",
  campus: "大学城",
  south: "江南枢纽",
  east: "东站",
  park: "临空园",
  airport: "花湖机场",
};
export const corridors = {
  bridge: "大桥",
  bypass: "老通道",
  urban: "市区",
  feeder: "机场支线",
};
const routes = [
  [
    "K1",
    "跨江快线",
    12,
    285,
    ["north", 0],
    ["south", 5, "bridge"],
    ["airport", 10, "feeder"],
  ],
  [
    "L2",
    "沿江线",
    18,
    280,
    ["old", 0],
    ["north", 8, "urban"],
    ["east", 23, "bypass"],
    ["airport", 17, "feeder"],
  ],
  [
    "D3",
    "大学城专线",
    20,
    275,
    ["campus", 0],
    ["north", 10, "urban"],
    ["south", 6, "bridge"],
    ["park", 7, "urban"],
  ],
  [
    "S4",
    "城际环线",
    25,
    300,
    ["old", 0],
    ["campus", 12, "urban"],
    ["east", 30, "bypass"],
    ["south", 8, "urban"],
  ],
  [
    "A5",
    "园区摆渡",
    10,
    282,
    ["south", 0],
    ["park", 9, "urban"],
    ["airport", 7, "feeder"],
  ],
  [
    "W6",
    "夜班车",
    45,
    1320,
    ["old", 0],
    ["north", 11, "urban"],
    ["south", 8, "bridge"],
    ["airport", 15, "feeder"],
  ],
  [
    "T7",
    "东站快车",
    26,
    301,
    ["east", 0],
    ["airport", 12, "feeder"],
  ],
  ["P8", "北岸接驳", 8, 270, ["old", 0], ["north", 6, "urban"]],
];
export function network() {
  const trips = [];
  for (const [code, line, interval, start, ...stops] of routes) {
    for (let day = 0; day <= 1; day++) {
      for (
        let first = start;
        first < (code === "W6" ? 1680 : 1390);
        first += interval
      ) {
        const origin = day * 1440 + first;
        if (origin > 2879) break;
        const id = code + "-" + origin;
        let time = origin;
        const segments = [];
        for (let k = 1; k < stops.length; k++) {
          const [to, duration, road] = stops[k];
          const from = stops[k - 1][0];
          segments.push({
            id,
            code,
            line,
            seq: k - 1,
            road,
            from,
            to,
            depart: time,
            arrive: time + duration,
          });
          time += duration;
        }
        trips.push({ id, segments });
      }
    }
  }
  return trips;
}
export function validate(trips) {
  const ids = new Set();
  for (const trip of trips) {
    ensure(
      trip.id && !ids.has(trip.id) && trip.segments.length,
      "班号重复或缺站",
    );
    ids.add(trip.id);
    let prior = null;
    for (const [seq, leg] of trip.segments.entries()) {
      ensure(leg.id === trip.id && leg.seq === seq, "段号错误");
      ensure(
        Object.hasOwn(places, leg.from) &&
          Object.hasOwn(places, leg.to) &&
          leg.from !== leg.to,
        "站名错误",
      );
      ensure(Object.hasOwn(corridors, leg.road), "路段错误");
      minute(leg.depart, "开车", 0, 4319);
      minute(leg.arrive, "到达", leg.depart + 1, 4319);
      if (prior)
        ensure(
          prior.to === leg.from && prior.arrive <= leg.depart,
          "班次断裂",
        );
      prior = leg;
    }
  }
  return trips;
}
