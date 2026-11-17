# ScriptMCPExamples

## Examples

Each file in `examples/` is an MCP tool. Together they show least-privilege Deno permissions while still being useful on their own.

| Tool | What it does | Sandbox lesson |
| --- | --- | --- |
| `hello` | Greet someone by name | No extra capabilities |
| `weather-forecast` | Forecast for a city via Open-Meteo | Hostname-scoped `net` |
| `git-inspect` | Status, log, diff, branch, or show | `run: ["git"]` with inspect-only argv |
| `github-lookup` | Repo, issues, PRs, and releases | `net` + optional `GITHUB_TOKEN` (never returned) |
| `workspace-notes` | Persist notes under `notes/` | `read`/`write` confined to `${workspace}/notes` |
| `csv-query` | Filter and project a workspace or home CSV | Scoped `read` plus `~` expansion; optional TOON output |
| `json-to-toon` | Convert a JSON string to TOON | Pure compute; no extra capabilities |
| `sqlite-select` | SELECT/WITH against a workspace or home DB | `run: ["sqlite3"]` plus SELECT-only SQL |
| `safe-file-read` | Read a home-directory file | `read` allow/deny plus credential redaction |
| `package-info` | npm / crates.io / PyPI lookup | Registry host allowlist |
| `wikipedia-summary` | Article extract and URL | Language-scoped `*.wikipedia.org` |
| `file-hash` | SHA-256 / SHA-1 / SHA-512 of a file | Exact digest with workspace- or home-scoped `read` |
| `ha-api-check` | Check that the Home Assistant API is up | `HA_URL` (with port) and `HA_TOKEN`; token is never returned |
| `ha-light-on` | Turn on a light by `entity_id` | Same Home Assistant credentials; calls `light.turn_on` |
| `ha-light-off` | Turn off a light by `entity_id` | Same Home Assistant credentials; calls `light.turn_off` |

Home Assistant tools live in [`examples/home-assistant/`](examples/home-assistant/). ScriptMCP loads only the top level of a scripts folder, so add that directory as its own scripts folder.

## Writing a tool

Each MCP tool is a TypeScript (or JavaScript) module that **default-exports a plain object**. Files that start with `_` or `.` are ignored (for example [`examples/_path.ts`](examples/_path.ts), [`examples/_toon.ts`](examples/_toon.ts), and [`examples/home-assistant/_ha.ts`](examples/home-assistant/_ha.ts) are shared helpers, not tools). The script has no dependency on an MCP SDK.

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

`${workspace}` expands to the configured scripts directory. `~` expands to `$HOME`. A trailing `/*` means that directory and its contents (Deno uses path prefixes, not globs). Use `"*"` in an allow or deny list for the unrestricted form of that flag (for example `net: ["*"]` → `--allow-net`). Empty lists grant or deny nothing for that capability.

`console.log` from a script is redirected to stderr so it cannot break MCP JSON.