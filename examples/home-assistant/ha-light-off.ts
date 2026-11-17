import { haFetch, haPermissions, lightEntityId } from "./_ha.ts";

export default {
  name: "ha-light-off",

  description:
    "Turn off a Home Assistant light. Use when the user asks to turn a light off. Pass entity_id such as light.kitchen. Reads HA_URL and HA_TOKEN from the environment; never returns the token.",

  inputSchema: {
    type: "object",
    properties: {
      entity_id: {
        type: "string",
        description: "Home Assistant light entity id (for example light.kitchen)",
      },
    },
    required: ["entity_id"],
  },

  permissions: haPermissions,

  annotations: {
    idempotentHint: true,
    openWorldHint: true,
  },

  async run({ entity_id }: { entity_id: string }) {
    const entityId = lightEntityId(entity_id);
    const result = await haFetch("services/light/turn_off", {
      method: "POST",
      body: { entity_id: entityId },
    });

    if (!result.ok) {
      throw new Error(`Home Assistant light.turn_off failed: ${result.status}`);
    }

    return {
      entity_id: entityId,
      url: result.url,
      status: result.status,
    };
  },
};
