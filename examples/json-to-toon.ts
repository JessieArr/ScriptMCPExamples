import { jsonToToon } from "./_toon.ts";

export default {
  name: "json-to-toon",

  description:
    "Convert a JSON string to TOON (Token-Oriented Object Notation), a compact format that is easier for models to read than pretty-printed JSON. Use when the user wants TOON output or to shrink structured data before further reasoning.",

  inputSchema: {
    type: "object",
    properties: {
      json: {
        type: "string",
        description: "JSON text to convert (object, array, or primitive)",
      },
    },
    required: ["json"],
  },

  annotations: {
    readOnlyHint: true,
    idempotentHint: true,
  },

  run({ json }: { json: string }) {
    const trimmed = json.trim();
    if (!trimmed) {
      throw new Error("json is required");
    }
    return jsonToToon(trimmed);
  },
};
