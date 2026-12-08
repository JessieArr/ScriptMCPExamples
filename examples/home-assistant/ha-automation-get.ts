import { haPermissions } from "./_ha.ts";
import { automationIdInputSchema, automationPath, automationRequest, validateAutomationInput } from "./_automation.ts";

export default {
  name: "ha-automation-get",
  description:
    "Read a full Home Assistant automation configuration by configuration ID, not entity ID. Uses HA_URL and HA_TOKEN; configuration endpoints require administrator access.",
  inputSchema: automationIdInputSchema,
  permissions: haPermissions,
  annotations: { readOnlyHint: true, openWorldHint: true },
  async run(args: { id: string }) {
    validateAutomationInput(args, automationIdInputSchema);
    const { id } = args;
    const result = await automationRequest(automationPath(id));
    return { id, config: result.body };
  },
};
