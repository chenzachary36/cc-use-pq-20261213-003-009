import { places } from "../timetable/service.js";
import { parse, format } from "../timetable/clock.js";
import { Notebook } from "../journey/selection.js";
function el(tag, text, props = {}) {
  const item = document.createElement(tag);
  item.textContent = text;
  Object.assign(item, props);
  return item;
}
const form = document.querySelector("#query");
const select = form.elements.from;
for (const [id, title] of Object.entries(places))
  if (id !== "airport") select.add(new Option(title, id));
const note = (text) =>
  (document.querySelector("[role=status]").textContent = text);
const drawer = document.querySelector("#drawer");
const results = document.querySelector("#results");
const book = new Notebook(localStorage);
let turn = 0;
let active = "search";
let worker;
function query() {
  const data = Object.fromEntries(new FormData(form));
  const ready = parse(data.ready);
  const cutoff = parse(
    data.cutoff,
    data.cutoff <= data.ready ? 1 : 0,
  );
  return {
    from: data.from,
    ready,
    cutoff,
    buffer: Number(data.buffer),
    changes: Number(data.changes),
  };
}
function invalidate() {
  turn++;
  drawer.replaceChildren();
  results.replaceChildren();
}
function launch(page = "search") {
  invalidate();
  active = page;
  const id = turn;
  try {
    const state = book.data();
    const current = query();
    const live = () => id === turn;
    function save(edit, next = page) {
      if (!live()) return;
      try {
        edit(book, state.version);
        launch(next);
      } catch (error) {
        note(error.message);
      }
    }
    const ctx = {
      el,
      state,
      save,
      drawer,
      note,
      live,
      format,
      places,
      launch,
    };
    note("计算中…");
    if (!worker) {
      worker = new Worker("/journey/worker.js", {
        type: "module",
      });
      worker.onerror = () => {
        worker.terminate();
        worker = null;
        note("时刻表不可用，请重试");
      };
    }
    worker.onmessage = async ({ data }) => {
      if (!live() || data.id !== id) return;
      if (data.error) {
        note(data.error);
        return;
      }
      const response = data.response;
      const { options, groups, impacts } = response;
      const late = groups.filter((g) => !g.ok).length;
      note(
        response.trips +
          " 班 · " +
          options.length +
          " 种选择 · " +
          late +
          " 组需改乘",
      );
      try {
        if (page !== "search") {
          const menu =
            page === "compare"
              ? await import("./changes.js")
              : page === "events"
                ? await import("./notices.js")
                : await import("./groups.js");
          if (!live()) return;
          menu.show(ctx, response);
        }
        if (!options.length) {
          results.append(el("h2", "没有能赶上的班次"));
          return;
        }
        const { draw } = await import("./draw.js");
        if (!live()) return;
        draw(results, ctx, response);
        performance.mark(page + "-visible");
      } catch (error) {
        if (live()) note(error.message);
      }
    };
    worker.postMessage({
      id,
      query: current,
      events: state.events,
      groups: state.groups,
    });
  } catch (error) {
    note(error.message);
  }
}
form.oninput = () => {
  invalidate();
  note("条件已变更，请查车");
};
form.onsubmit = (e) => {
  e.preventDefault();
  launch();
};
document.querySelector("#events").onclick = () =>
  launch("events");
document.querySelector("#groups").onclick = () =>
  launch("groups");
document.querySelector("#compare").onclick = () =>
  launch("compare");
window.onstorage = (event) => {
  if (event.key === book.key) launch(active);
};
launch();
