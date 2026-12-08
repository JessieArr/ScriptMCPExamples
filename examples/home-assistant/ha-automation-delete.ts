import { haPermissions } from "./_ha.ts";
import { automationIdInputSchema, automationPath, automationRequest, validateAutomationInput } from "./_automation.ts";

export default {
  name: "ha-automation-delete",
  description:
    "Delete a Home Assistant automation by configuration ID, not entity ID. Uses HA_URL and HA_TOKEN; requires administrator access. No confirmation or backup is performed.",
  inputSchema: automationIdInputSchema,
  permissions: haPermissions,
  annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: true },
  async run(args: { id: string }) {
    validateAutomationInput(args, automationIdInputSchema);
    const { id } = args;
    const result = await automationRequest(automationPath(id), "DELETE");
    return { id, status: result.status, result: result.body };
  },
};
