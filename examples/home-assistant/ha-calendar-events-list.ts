import { entityField, queryPath, readTool, timestampField } from "./_read.ts";

export default readTool(
  "ha-calendar-events-list", "Read events from one calendar between required start and end timestamps.",
  args => queryPath(`calendars/${encodeURIComponent(args.entity_id as string)}`, { start: args.start, end: args.end }),
  {
    entity_id: { ...entityField, pattern: "^calendar\\.[a-z0-9_]+$", description: "Calendar entity ID, for example calendar.personal." },
    start: timestampField, end: timestampField,
  },
  ["entity_id", "start", "end"],
);
