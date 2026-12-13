export function ensure(value, why) {
  if (!value) throw new RangeError(why);
}
export function minute(n, name, min = 0, max = 2879) {
  ensure(
    Number.isInteger(n) && n >= min && n <= max,
    name + "超出范围",
  );
  return n;
}
export function format(n) {
  minute(n, "时间", 0, 4319);
  const day = ["", "次日 ", "第三日 "][Math.floor(n / 1440)];
  return (
    day +
    String(Math.floor((n % 1440) / 60)).padStart(2, "0") +
    ":" +
    String(n % 60).padStart(2, "0")
  );
}
export function parse(text, day = 0) {
  ensure(
    typeof text === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(text),
    "时间格式应为时:分",
  );
  const [hour, min] = text.split(":").map(Number);
  return minute(day, "日期", 0, 1) * 1440 + hour * 60 + min;
}
