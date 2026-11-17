import { haFetch, haPermissions } from "./_ha.ts";

export default {
  name: "ha-api-check",

  description:
    "Check whether the Home Assistant API is running. Use when the user asks if Home Assistant is up or reachable. Reads HA_URL and HA_TOKEN from the environment; never returns the token.",

  inputSchema: {
    type: "object",
    properties: {},
  },

  permissions: haPermissions,

  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },

  async run() {
    try {
      const result = await haFetch("");
      const message = typeof (result.body as { message?: unknown } | null)?.message === "string"
        ? (result.body as { message: string }).message
        : "";
      return {
        running: result.ok,
        url: result.url,
        status: result.status,
        message,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "request failed";
      if (!message.startsWith("Home Assistant request failed:")) {
        throw error;
      }
      return {
        running: false,
        error: message,
      };
    }
  },
};
