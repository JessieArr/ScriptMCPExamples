import { entityField, readTool } from "./_read.ts";

export default readTool(
  "ha-state-get", "Read the current state and attributes of one entity.",
  args => `states/${encodeURIComponent(args.entity_id as string)}`,
  { entity_id: entityField }, ["entity_id"],
);
