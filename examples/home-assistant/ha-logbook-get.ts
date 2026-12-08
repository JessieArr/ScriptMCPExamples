import { entityField, periodFields, periodPath, queryPath, readTool } from "./_read.ts";

export default readTool(
  "ha-logbook-get", "Read logbook entries for a period (requires logbook). Unfiltered queries can be large.",
  args => queryPath(periodPath("logbook", args), { end_time: args.end_time, entity: args.entity_id }),
  { ...periodFields, entity_id: entityField },
);
