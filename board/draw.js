function chart(root, ctx, options, query) {
  const { el, format } = ctx;
  const height = 32 + options.length * 32;
  const canvas = el("canvas", "", {
    height,
    width: 1000,
    ariaLabel: "各方案相对出发与截止的用时",
  });
  const c = canvas.getContext("2d");
  c.font = "16px system-ui";
  const scale = 780 / (query.cutoff - query.ready);
  const x = (t) => 96 + (t - query.ready) * scale;
  c.fillStyle = "#123969";
  c.fillText(format(query.ready), 96, 22);
  c.fillText(format(query.cutoff), 876, 22);
  for (const [i, option] of options.entries()) {
    const y = 34 + i * 32;
    c.fillStyle = "#35506a";
    c.fillText(String(i + 1), 16, y + 16);
    c.fillStyle = "#ead5ad";
    c.fillRect(
      x(option.depart),
      y + 6,
      scale * (option.arrive - option.depart),
      9,
    );
    for (const [j, ride] of option.rides.entries()) {
      c.fillStyle = ride.lag
        ? "#ae481d"
        : ["#295994", "#168277", "#5859a6", "#536778"][j];
      c.fillRect(
        x(ride.depart),
        y,
        scale * (ride.arrive - ride.depart),
        21,
      );
    }
    c.fillStyle = "#194259";
    c.fillText("余 " + option.slack + " 分", 884, y + 17);
  }
  root.append(canvas);
}
export function draw(root, ctx, { options, query }) {
  const { el, format, places, save } = ctx;
  chart(root, ctx, options, query);
  const stack = el("div", "");
  const more = el("button", "查看更多");
  let index = 0;
  function append() {
    const end = Math.min(index + 10, options.length);
    for (; index < end; index++) {
      const plan = options[index];
      const article = el("article", "");
      const details = el("details", "");
      const label =
        index +
        1 +
        " · " +
        format(plan.depart) +
        " 至 " +
        format(plan.arrive) +
        " · 换乘 " +
        plan.changes +
        " 次";
      details.append(el("summary", label));
      for (const [k, r] of plan.rides.entries()) {
        const lead = k ? "换乘等候 " + r.wait + " 分钟 · " : "";
        details.append(
          el(
            "p",
            lead +
              r.id +
              " " +
              r.line +
              " " +
              places[r.from] +
              " " +
              format(r.depart) +
              " → " +
              places[r.to] +
              " " +
              format(r.arrive) +
              " · 途中延误 " +
              r.lag +
              " 分钟",
          ),
        );
      }
      const input = el("input", "", {
        placeholder: "同行组名称",
        maxLength: 32,
      });
      const keep = el("button", "保存选乘");
      keep.onclick = () => {
        const name = input.value.trim();
        if (!name) {
          ctx.note("请填写同行组名称");
          return;
        }
        save(
          (book, v) =>
            book.save(v, { name, query, original: plan }),
          "groups",
        );
      };
      details.append(input, keep);
      article.append(details);
      stack.append(article);
    }
    more.hidden = index === options.length;
  }
  more.onclick = append;
  append();
  root.append(stack, more);
}
