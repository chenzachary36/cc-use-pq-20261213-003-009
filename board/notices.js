import { corridors } from "../timetable/service.js";
import { parse } from "../timetable/clock.js";
import { notices } from "../timetable/incident.js";
export function show(
  { el, drawer, save, state, format, note },
  { impacts },
) {
  const form = el("form", "");
  const road = el("select", "", { name: "road" });
  for (const [key, value] of Object.entries(corridors))
    road.add(new Option(value, key));
  function field(title, input) {
    const label = el("label", title);
    label.append(input);
    form.append(label);
  }
  field("通道", road);
  for (const [name, title, value] of [
    ["start", "今日起点", "07:00"],
    ["end", "结束时间", "08:00"],
    ["extra", "增加分钟", "20"],
  ]) {
    const input = el("input", "", {
      name,
      value,
      type: name === "extra" ? "number" : "time",
      required: true,
    });
    field(title, input);
  }
  form.append(el("button", "加入路况"));
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      const values = Object.fromEntries(new FormData(form));
      const event = {
        id: crypto.randomUUID(),
        road: values.road,
        start: parse(values.start),
        end: parse(values.end, values.end < values.start ? 1 : 0),
        extra: Number(values.extra),
      };
      const events = notices([...state.events, event]);
      save((book, v) =>
        book.update(v, (current) => {
          current.events = events;
        }),
      );
    } catch (error) {
      note(error.message);
    }
  };
  drawer.append(el("h2", "按实际进入通道的时刻判断"), form);
  for (const item of state.events) {
    const text =
      corridors[item.road] +
      " " +
      format(item.start) +
      " 至 " +
      format(item.end) +
      " 增加 " +
      item.extra +
      " 分钟，涉及 " +
      impacts[item.id] +
      " 段";
    const row = el("p", text);
    row.append(
      el("button", "撤回", {
        onclick: () =>
          save((book, v) =>
            book.update(v, (current) => {
              current.events = current.events.filter(
                (x) => x.id !== item.id,
              );
            }),
          ),
      }),
    );
    drawer.append(row);
  }
}
