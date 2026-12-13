import { inspect } from "./query.js";
import { find, dominates } from "./frontier.js";
export function contrast(graph, normal, query) {
  const prior = find(normal, query).result;
  const now = find(graph, query).result;
  const changes = [];
  const originalKeys = new Set(prior.map((p) => p.key));
  const currentKeys = new Set(now.map((p) => p.key));
  for (const plan of prior) {
    const { ok, current, conflicts } = inspect(
      query,
      graph,
      plan,
    );
    const replacement = now.find(
      (x) => x.key !== current.key && dominates(x, current),
    );
    const state = !ok
      ? "无法兑现"
      : currentKeys.has(plan.key)
        ? "仍在候选"
        : "存在更合适选择";
    const delta = current.arrive - plan.arrive;
    const margins = [];
    for (const [i, ride] of current.rides.entries()) {
      const before = plan.rides[i];
      const lost = before.wait - ride.wait;
      margins.push({
        stop: ride.from,
        wait: ride.wait,
        lost,
        margin: i ? ride.wait - query.buffer : ride.wait,
        delayedBy: ride.depart - before.depart,
      });
    }
    changes.push({
      key: plan.key,
      prior: plan,
      current,
      state,
      delta,
      margins,
      conflicts,
      alternative: ok ? (replacement ?? null) : null,
    });
  }
  return {
    changes,
    added: now.filter((x) => !originalKeys.has(x.key)),
    affected: changes.filter(
      (x) =>
        x.delta || x.margins.some((m) => m.lost || m.delayedBy),
    ).length,
    missed: changes.filter((x) => x.conflicts.length).length,
  };
}
