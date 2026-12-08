import { entityListField, periodFields, periodPath, queryPath, readTool } from "./_read.ts";

export default readTool(
  "ha-history-get", "Read historical entity states (requires recorder/history). Unfiltered queries can be large.",
  args => queryPath(periodPath("history/period", args), {
    filter_entity_id: args.entity_ids, end_time: args.end_time,
    minimal_response: args.minimal_response, no_attributes: args.no_attributes,
    significant_changes_only: args.significant_changes_only,
  }),
  {
    ...periodFields, entity_ids: entityListField,
    minimal_response: { type: "boolean", description: "Return abbreviated intermediate states." },
    no_attributes: { type: "boolean", description: "Omit attributes." },
    significant_changes_only: { type: "boolean", description: "Request only significant changes. False omits the flag; HA defaults apply." },
  },
);
