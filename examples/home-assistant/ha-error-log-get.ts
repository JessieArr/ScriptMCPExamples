import { readTool } from "./_read.ts";

export default readTool(
  "ha-error-log-get", "Read the Home Assistant error log as plain text; it may contain sensitive diagnostic information.",
  "error_log", {}, [], "text",
);
