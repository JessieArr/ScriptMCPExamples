import { haPermissions } from "./_ha.ts";
import { automationRequest, validateAutomationInput } from "./_automation.ts";

export default {
  name: "ha-automation-list",
  description:
    "List Home Assistant automation entities and their configuration IDs from /api/states. Does not return full configurations or automations without a loaded entity. Uses HA_URL and HA_TOKEN.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  permissions: haPermissions,
  annotations: { readOnlyHint: true, openWorldHint: true },
  async run(args: Record<string, unknown> = {}) {
    validateAutomationInput(args, { type: "object", properties: {}, additionalProperties: false });
    const result = await automationRequest("states");
    if (!Array.isArray(result.body)) {
      throw new Error("Home Assistant returned an invalid states response");
    }
    return result.body
      .filter((state) => typeof state?.entity_id === "string" && state.entity_id.startsWith("automation."))
      .map((state) => ({
        entity_id: state.entity_id,
        id: state.attributes?.id ?? null,
        alias: state.attributes?.friendly_name ?? null,
        state: state.state,
      }));
  },
};
