import { network, validate } from "../timetable/service.js";
import { adjust } from "../timetable/incident.js";
import { request } from "../connection/query.js";
import { find } from "../connection/frontier.js";
import { recheck, pin } from "./selection.js";
const timetable = validate(network());
export function answer(input) {
  const graph = adjust(timetable, input.events);
  const query = request(input.query);
  const { result, examined } = find(graph, query);
  const groups = input.groups.map((group) => ({
    ...group,
    ...recheck(group, graph),
  }));
  const options = result.map(
    (route) => pin(query, route, graph, "候选").original,
  );
  return {
    options,
    examined,
    groups,
    impacts: graph.impacts,
    query,
    trips: timetable.length,
  };
}
