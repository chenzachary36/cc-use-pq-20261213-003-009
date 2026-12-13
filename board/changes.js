import { network } from "../timetable/service.js";
import { adjust } from "../timetable/incident.js";
import { contrast } from "../connection/compare.js";
export function show(
  { el, drawer, state, places, format },
  { query },
) {
  const services = network();
  const actual = adjust(services, state.events);
  const original = adjust(services, []);
  const { changes, added, affected, missed } = contrast(
    actual,
    original,
    query,
  );
  drawer.append(
    el("h2", "原时刻对照"),
    el(
      "p",
      "原有 " +
        changes.length +
        " 种，时刻受影响 " +
        affected +
        " 种，无法兑现 " +
        missed +
        " 种",
    ),
  );
  if (!changes.length)
    drawer.append(el("p", "原定时刻内没有可选班次"));
  for (const {
    prior,
    current,
    state: status,
    delta,
    margins,
    conflicts,
    alternative,
  } of changes) {
    const item = el("details", "", { className: "group" });
    const summary =
      prior.rides.map((r) => r.id).join(" → ") + " · " + status;
    item.append(el("summary", summary));
    item.append(
      el(
        "p",
        "原抵达 " +
          format(prior.arrive) +
          " · 现末车到站 " +
          format(current.arrive) +
          " · 晚 " +
          delta +
          " 分钟",
      ),
    );
    for (const [i, m] of margins.entries()) {
      const text = i ? "换乘余量" : "距最早出发";
      const line =
        places[m.stop] +
        " " +
        text +
        " " +
        m.margin +
        " 分钟 · 发车推迟 " +
        m.delayedBy +
        " 分钟";
      item.append(el("p", line));
    }
    for (const issue of conflicts)
      item.append(
        el(
          "p",
          places[issue.at] +
            " " +
            issue.reason +
            " " +
            issue.missing +
            " 分钟",
        ),
      );
    if (alternative) {
      const link = alternative.rides.map((r) => r.id).join(" → ");
      item.append(
        el(
          "p",
          "可比较 " +
            link +
            " · " +
            format(alternative.arrive) +
            " 到达",
        ),
      );
    }
    drawer.append(item);
  }
  if (added.length) {
    drawer.append(el("h2", "新进入候选"));
    for (const option of added)
      drawer.append(
        el(
          "p",
          option.rides.map((r) => r.id).join(" → ") +
            " · " +
            format(option.depart) +
            " 至 " +
            format(option.arrive),
        ),
      );
  }
}
