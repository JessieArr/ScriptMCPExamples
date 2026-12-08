import { haFetch, haPermissions } from "./_ha.ts";

type Field = { type: "string" | "boolean" | "array"; description: string; format?: string; pattern?: string; items?: { type: string; pattern: string }; minItems?: number };
type Args = Record<string, unknown>;
const entityPattern = "^[a-z0-9_]+\\.[a-z0-9_]+$";
export const entityField: Field = { type: "string", pattern: entityPattern, description: "Entity ID, for example light.kitchen." };
export const timestampField: Field = { type: "string", format: "date-time", description: "ISO 8601 timestamp with timezone, for example 2026-01-01T00:00:00Z." };
export const periodFields = {
  timestamp: { ...timestampField, description: "Period start; defaults to one day ago when omitted." },
  end_time: { ...timestampField, description: "Optional period end." },
};

export function periodPath(path: string, args: Args): string {
  return args.timestamp ? `${path}/${encodeURIComponent(args.timestamp as string)}` : path;
}

export function queryPath(path: string, values: Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    // HA history flags are presence-based: false must be omitted.
    if (value === undefined || value === false) continue;
    query.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  return query.size ? `${path}?${query}` : path;
}

export function readTool(
  name: string,
  description: string,
  path: string | ((args: Args) => string),
  properties: Record<string, Field> = {},
  required: string[] = [],
  responseType: "json" | "text" | "image" = "json",
) {
  return {
    name,
    description: `${description} Uses HA_URL and HA_TOKEN. Read-only; credentials are never returned.`,
    inputSchema: { type: "object", properties, required, additionalProperties: false },
    permissions: haPermissions,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run(args: Args = {}) {
      if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Arguments must be an object");
      for (const key of required) {
        if (args[key] === undefined) throw new Error(`${key} is required`);
      }
      for (const [key, value] of Object.entries(args)) {
        const field = properties[key];
        if (!field) throw new Error(`Unknown argument: ${key}`);
        if (field.type === "array") {
          if (!Array.isArray(value) || !value.length || value.some(item => typeof item !== "string" || !new RegExp(field.items!.pattern).test(item))) {
            throw new Error(`${key} must be a nonempty array of entity IDs`);
          }
        } else if (typeof value !== field.type) {
          throw new Error(`${key} must be a ${field.type}`);
        }
        if (field.pattern && !new RegExp(field.pattern).test(value as string)) throw new Error(`Invalid ${key}`);
        if (field.format === "date-time" && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value as string) || !Number.isFinite(Date.parse(value as string)))) {
          throw new Error(`${key} must be an ISO 8601 timestamp with timezone`);
        }
      }
      const start = args.start ?? args.timestamp;
      const end = args.end ?? args.end_time;
      if (typeof start === "string" && typeof end === "string" && Date.parse(start) >= Date.parse(end)) {
        throw new Error("Period end must be after start");
      }
      const result = await haFetch(typeof path === "string" ? path : path(args), { responseType });
      if (!result.ok) throw new Error(`Home Assistant read request failed (${result.status}): ${JSON.stringify(result.body)}`);
      if (responseType === "json" && result.body === null) throw new Error("Home Assistant returned an invalid JSON response");
      return result.body;
    },
  };
}

export const entityListField: Field = {
  type: "array", minItems: 1, items: { type: "string", pattern: entityPattern },
  description: "Only include these entity IDs. Omit to include all entities (potentially large).",
};
