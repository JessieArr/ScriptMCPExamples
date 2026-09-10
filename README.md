# ScriptMCPExamples

## Writing a tool

Each MCP tool is a TypeScript (or JavaScript) module that **default-exports a plain object**. Files that start with `_` or `.` are ignored. The script has no dependency on an MCP SDK.

```ts
export default {
  name: "tool_name",

  description:
    "Describe what this tool does and when the LLM should use it.",

  inputSchema: {
    type: "object",
    properties: {
      value: {
        type: "string",
        description: "Description of this argument",
      },
    },
    required: ["value"],
  },

  permissions: {
    read: { allow: [], deny: [] },
    write: { allow: [], deny: [] },
    net: { allow: [], deny: [] },
    env: { allow: [], deny: [] },
    run: { allow: [], deny: [] },
    sys: { allow: [], deny: [] },
  },

  async run(args) {
    return {
      result: args.value,
    };
  },
};
```

### Supported fields

```ts
export default {
  // Required
  name: string,
  description: string,
  run: async (args) => any,

  // Optional
  inputSchema?: JSONSchema,
  outputSchema?: JSONSchema,

  permissions?: {
    read?: string[] | { allow?: string[], deny?: string[] },
    write?: string[] | { allow?: string[], deny?: string[] },
    net?: string[] | { allow?: string[], deny?: string[] },
    env?: string[] | { allow?: string[], deny?: string[] },
    run?: string[] | { allow?: string[], deny?: string[] },
    sys?: string[] | { allow?: string[], deny?: string[] },
  },

  annotations?: {
    readOnlyHint?: boolean,
    destructiveHint?: boolean,
    idempotentHint?: boolean,
    openWorldHint?: boolean,
  },
};
```

| Field | Role |
| --- | --- |
| `name` | MCP tool name. If omitted, defaults to the file stem. |
| `description` | Exposed to the LLM; explain what the tool does and when to use it. |
| `inputSchema` | JSON Schema for arguments passed to `run()`. The host validates `args` against this before invocation. |
| `outputSchema` | Optional JSON Schema for the structured value returned by `run()`. |
| `permissions` | Deno capabilities requested by the script. The host may restrict or reject these according to its policy. |
| `annotations` | Standard MCP tool behavior hints. |
| `run(args)` | Implements the tool. May be `async`. A string return becomes MCP text content; any other JSON value is returned as structured content. |

### Permissions

Deno runs with `--no-prompt`. By default a script may only read the scripts directory and the embedded host file. Extra rights come from:

- `--allow-all` on the CLI
- `--deno-arg=--allow-env` (repeatable)
- a `permissions` object on the script

Example:

```ts
permissions: {
  read: {
    allow: ["~/*"],
    deny: ["~/.ssh/*"],
  },
  write: {
    allow: ["${workspace}/*"],
    deny: ["${workspace}/.secrets/*"],
  },
  net: ["api.github.com"],
  env: ["GITHUB_TOKEN"],
  run: ["git"],
  sys: ["hostname", "osRelease"],
}
```

A bare string array is shorthand for `{ allow: [...] }`. The object form lets you grant broad access and carve out exclusions.

These map to Deno flags:

```text
--allow-read / --deny-read
--allow-write / --deny-write
--allow-net / --deny-net
--allow-env / --deny-env
--allow-run / --deny-run
--allow-sys / --deny-sys
```

`${workspace}` expands to the configured scripts directory. Use `"*"` in an allow or deny list for the unrestricted form of that flag (for example `net: ["*"]` → `--allow-net`). Empty lists grant or deny nothing for that capability.

`console.log` from a script is redirected to stderr so it cannot break MCP JSON.