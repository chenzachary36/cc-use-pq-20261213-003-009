import { summarize } from "./query.js";
export function dominates(a, b) {
  return (
    a.arrive <= b.arrive &&
    a.depart >= b.depart &&
    a.changes <= b.changes
  );
}
function reduce(pool, item) {
  if (pool.some((old) => dominates(old, item))) return false;
  for (let i = pool.length - 1; i >= 0; i--)
    if (dominates(item, pool[i])) pool.splice(i, 1);
  pool.push(item);
  return true;
}
function lowerBound(list, time) {
  let l = 0,
    r = list.length;
  while (l < r) {
    const mid = (l + r) >> 1;
    if (list[mid].depart < time) l = mid + 1;
    else r = mid;
  }
  return l;
}
export function find(graph, query) {
  const labels = new Map();
  const queue = [
    {
      stop: query.from,
      arrive: query.ready,
      changes: -1,
      legs: [],
    },
  ];
  const result = [];
  let examined = 0;
  for (let i = 0; i < queue.length; i++) {
    const path = queue[i];
    if (
      path.changes >= 0 &&
      !labels.get(path.stop).includes(path)
    )
      continue;
    const start =
      path.arrive + (path.legs.length ? query.buffer : 0);
    const options = graph.nodes.get(path.stop) ?? [];
    for (
      let j = lowerBound(options, start);
      j < options.length;
      j++
    ) {
      const first = options[j];
      if (first.depart >= query.cutoff) break;
      if (first.id === path.legs.at(-1)?.id) continue;
      const run = graph.services.get(first.id);
      const legs = path.legs.slice();
      for (let k = first.seq; k < run.length; k++) {
        const segment = run[k];
        examined++;
        if (segment.arrive > query.cutoff) break;
        legs.push(segment);
        if (segment.to === "airport") {
          reduce(result, summarize(query, legs));
          break;
        }
        if (path.changes + 1 >= query.changes) continue;
        if (!labels.has(segment.to)) labels.set(segment.to, []);
        const next = {
          arrive: segment.arrive,
          depart: legs[0].depart,
          changes: path.changes + 1,
          stop: segment.to,
          legs: legs.slice(),
        };
        if (reduce(labels.get(next.stop), next)) queue.push(next);
      }
    }
  }
  result.sort(
    (a, b) =>
      a.arrive - b.arrive ||
      a.changes - b.changes ||
      b.depart - a.depart,
  );
  return { result, examined };
}
