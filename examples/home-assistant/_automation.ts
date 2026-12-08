import { haFetch } from "./_ha.ts";

export const automationIdSchema = {
  type: "string",
  minLength: 1,
  pattern: "^[A-Za-z0-9_-]+$",
  description: "Configuration ID, not an automation.* entity ID. Use a unique ID when creating.",
};

// Validate the configuration envelope here; Home Assistant validates integration-
// specific triggers, conditions, actions, templates, and blueprint inputs.
const objectOrObjectList = {
  anyOf: [
    { type: "object" },
    { type: "array", items: { type: "object" } },
  ],
};
const conditions = {
  anyOf: [
    { type: "string" },
    { type: "object" },
    { type: "array", items: { anyOf: [{ type: "object" }, { type: "string" }] } },
  ],
};

export const automationConfigSchema = {
  type: "object",
  properties: {
    id: automationIdSchema,
    alias: { type: "string" },
    description: { type: "string" },
    triggers: objectOrObjectList,
    trigger: objectOrObjectList,
    conditions,
    condition: conditions,
    actions: objectOrObjectList,
    action: objectOrObjectList,
    mode: { type: "string", enum: ["single", "restart", "queued", "parallel"] },
    max: { type: "integer", minimum: 1 },
    max_exceeded: { type: "string" },
    initial_state: { type: "boolean" },
    variables: { type: "object" },
    trigger_variables: { type: "object" },
    trace: { type: "object" },
    use_blueprint: {
      type: "object",
      properties: {
        path: { type: "string", minLength: 1 },
        input: { type: "object" },
      },
      required: ["path"],
      additionalProperties: false,
    },
  },
  additionalProperties: false,
  anyOf: [
    { required: ["use_blueprint"] },
    {
      allOf: [
        { anyOf: [{ required: ["triggers"] }, { required: ["trigger"] }] },
        { anyOf: [{ required: ["actions"] }, { required: ["action"] }] },
      ],
    },
  ],
};

export const automationIdInputSchema = {
  type: "object",
  properties: { id: automationIdSchema },
  required: ["id"],
  additionalProperties: false,
};

export const automationWriteInputSchema = {
  type: "object",
  properties: { id: automationIdSchema, config: automationConfigSchema },
  required: ["id", "config"],
  additionalProperties: false,
};

// Enforce the JSON Schema keywords used above, including those the ScriptMCP
// host currently ignores. This is deliberately not a general JSON Schema engine.
type Schema = {
  type?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: Schema;
  anyOf?: Schema[];
  allOf?: Schema[];
  enum?: unknown[];
  minLength?: number;
  minimum?: number;
  pattern?: string;
};

export function validateAutomationInput(value: unknown, schema: Schema, path = "args"): void {
  const object = typeof value === "object" && value !== null && !Array.isArray(value);
  if (schema.type) {
    const valid = schema.type === "object" ? object
      : schema.type === "array" ? Array.isArray(value)
      : schema.type === "integer" ? Number.isInteger(value)
      : typeof value === schema.type;
    if (!valid) throw new Error(`${path}: expected ${schema.type}`);
  }
  if (schema.enum && !schema.enum.includes(value)) {
    throw new Error(`${path}: expected one of ${schema.enum.join(", ")}`);
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      throw new Error(`${path}: string is too short`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      throw new Error(`${path}: invalid format`);
    }
  }
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum) {
    throw new Error(`${path}: must be at least ${schema.minimum}`);
  }
  if (object) {
    const record = value as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(record, key)) throw new Error(`${path}: missing ${key}`);
    }
    for (const [key, item] of Object.entries(record)) {
      if (schema.properties && Object.hasOwn(schema.properties, key)) {
        validateAutomationInput(item, schema.properties[key], `${path}.${key}`);
      } else if (schema.additionalProperties === false) {
        throw new Error(`${path}: unknown property ${key}`);
      }
    }
  }
  if (Array.isArray(value) && schema.items) {
    value.forEach((item, index) => validateAutomationInput(item, schema.items!, `${path}[${index}]`));
  }
  for (const branch of schema.allOf ?? []) validateAutomationInput(value, branch, path);
  if (schema.anyOf && !schema.anyOf.some((branch) => {
    try {
      validateAutomationInput(value, branch, path);
      return true;
    } catch {
      return false;
    }
  })) {
    throw new Error(`${path}: does not match any allowed shape (supply triggers and actions, or use_blueprint, for a configuration)`);
  }
}

export function automationPath(id: string): string {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error("id must be a configuration ID containing only letters, digits, underscores, or hyphens (not an automation.* entity ID)");
  }
  return `config/automation/config/${encodeURIComponent(id)}`;
}

export async function automationRequest(
  path: string,
  method = "GET",
  body?: unknown,
) {
  const result = await haFetch(path, { method, body });
  if (!result.ok) {
    // Return HA's validation errors, but never echo the token or request headers.
    throw new Error(`Home Assistant automation request failed (${result.status}): ${JSON.stringify(result.body)}`);
  }
  return result;
}

export async function saveAutomation(id: string, config: Record<string, unknown>) {
  validateAutomationInput({ id, config }, automationWriteInputSchema);
  if (config.id !== undefined && config.id !== id) {
    throw new Error("config.id must match the path id");
  }
  const result = await automationRequest(automationPath(id), "POST", config);
  return { id, status: result.status, result: result.body };
}
