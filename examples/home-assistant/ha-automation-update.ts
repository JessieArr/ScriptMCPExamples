import { haPermissions } from "./_ha.ts";
import { automationWriteInputSchema, saveAutomation, validateAutomationInput } from "./_automation.ts";

export default {
  name: "ha-automation-update",
  description:
    "Replace a Home Assistant automation's complete configuration. Read it first; omitted fields are not preserved. WARNING: an unknown ID creates a new automation. Home Assistant's POST endpoint is an upsert. Uses HA_URL and HA_TOKEN; requires administrator access. No confirmation or backup is performed.",
  inputSchema: automationWriteInputSchema,
  permissions: haPermissions,
  annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: true },
  async run(args: { id: string; config: Record<string, unknown> }) {
    validateAutomationInput(args, automationWriteInputSchema);
    return await saveAutomation(args.id, args.config);
  },
};
