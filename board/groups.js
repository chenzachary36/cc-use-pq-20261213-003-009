import { find } from "../connection/frontier.js";
import { network } from "../timetable/service.js";
import { adjust } from "../timetable/incident.js";
export function show(
  { el, drawer, save, format, places, state, live },
  { groups },
) {
  drawer.append(el("h2", "同行组 · " + groups.length));
  for (const group of groups) {
    const { name, query, original, current, conflicts, status } =
      group;
    const box = el("div", "", { className: "group" });
    box.append(
      el("strong", name + " · " + status),
      el(
        "p",
        places[query.from] +
          " 出发 · 截止 " +
          format(query.cutoff),
      ),
    );
    box.append(
      el(
        "p",
        "原定到达 " +
          format(original.arrive) +
          " · 当前末班到达 " +
          format(current.arrive),
      ),
    );
    for (const [i, r] of current.rides.entries()) {
      const prior = original.rides[i];
      box.append(
        el(
          "p",
          r.id +
            " " +
            places[r.from] +
            " " +
            format(prior.depart) +
            " → " +
            format(r.depart) +
            " 开，" +
            places[r.to] +
            " " +
            format(prior.arrive) +
            " → " +
            format(r.arrive) +
            " 到",
        ),
      );
    }
    for (const c of conflicts)
      box.append(
        el(
          "p",
          places[c.at] +
            " " +
            c.reason +
            "，差 " +
            c.missing +
            " 分钟",
        ),
      );
    const discard = el("button", "移除 " + name);
    discard.onclick = () =>
      save((book, v) => book.remove(v, name));
    box.append(discard);
    const alternatives = el("div", "");
    const choose = el("button", "比较改乘");
    choose.onclick = () => {
      if (!live()) return;
      const graph = adjust(network(), state.events);
      const { result } = find(graph, query);
      const options = result.filter(
        (x) => x.key !== original.key,
      );
      alternatives.replaceChildren();
      if (!options.length)
        alternatives.append(el("p", "原出发条件下无其他方案"));
      for (const plan of options) {
        const item = el(
          "p",
          format(plan.depart) +
            " → " +
            format(plan.arrive) +
            " " +
            plan.rides.map((r) => r.id).join(" / "),
        );
        item.append(
          el("button", "改选", {
            onclick: () =>
              save((book, v) =>
                book.save(
                  v,
                  { name, query, original: plan },
                  true,
                ),
              ),
          }),
        );
        alternatives.append(item);
      }
    };
    box.append(choose, alternatives);
    drawer.append(box);
  }
}
