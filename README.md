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
| `ha-automation-list` | List loaded automation entities and configuration IDs | Same credentials; reads `/api/states` |
| `ha-automation-get` | Read a complete automation configuration | Administrator token; configuration ID, not entity ID |
| `ha-automation-create` | Save an automation with a caller-chosen ID | Administrator token; POST is an upsert |
| `ha-automation-update` | Replace a complete automation configuration | Administrator token; POST is an upsert |
| `ha-automation-delete` | Delete an automation configuration | Administrator token; no confirmation or backup |

Home Assistant tools live in [`examples/home-assistant/`](examples/home-assistant/). ScriptMCP loads only the top level of a scripts folder, so add that directory as its own scripts folder.

## Home Assistant REST reads

The tools in `examples/home-assistant/` cover the documented [REST API](https://developers.home-assistant.io/docs/api/rest/) GET endpoints. They use the same `HA_URL` (including port) and `HA_TOKEN` credentials as the existing tools, request only GETs, and carry read-only annotations. This scope excludes WebSocket commands, integration-specific/internal APIs (apart from the existing automation tools), and POST endpoints such as template rendering.

| Tool | GET endpoint | Arguments |
| --- | --- | --- |
| `ha-api-check` (existing) | `/api/` | None |
| `ha-config-get` | `/api/config` | None |
| `ha-components-list` | `/api/components` | None |
| `ha-events-list` | `/api/events` | None; lists listeners, not an event stream |
| `ha-services-list` | `/api/services` | None; lists services without calling them |
| `ha-states-list` | `/api/states` | None |
| `ha-state-get` | `/api/states/<entity_id>` | Required `entity_id` |
| `ha-history-get` | `/api/history/period[/<timestamp>]` | Optional `timestamp`, `end_time`, `entity_ids` array, `minimal_response`, `no_attributes`, `significant_changes_only` |
| `ha-logbook-get` | `/api/logbook[/<timestamp>]` | Optional `timestamp`, `end_time`, `entity_id` |
| `ha-error-log-get` | `/api/error_log` | None; returns plain text |
| `ha-camera-image-get` | `/api/camera_proxy/<entity_id>` | Required `camera.*` `entity_id`; returns `{ mimeType, data, encoding: "base64" }` |
| `ha-calendars-list` | `/api/calendars` | None |
| `ha-calendar-events-list` | `/api/calendars/<entity_id>` | Required `calendar.*` `entity_id`, `start`, `end` |

- Dates must be ISO 8601 timestamps with a timezone, such as `2026-01-01T00:00:00Z`. If both period bounds are supplied, the end must be after the start. History/logbook default to one day ago when `timestamp` is omitted.
- History `entity_ids` maps to HA's comma-separated `filter_entity_id`; logbook `entity_id` maps to `entity`. History flags are sent only when `true`; `false` or omission leaves the server default in effect.
- JSON endpoints return the HA response body unchanged. HTTP failures become tool errors with status and response details. The existing API check instead reports availability.
- History, logbook, cameras, and calendars require the corresponding HA integrations and token permissions. Configuration access may require administrator privileges. Endpoint availability can vary by HA version.
- Unfiltered state/history/logbook responses and camera images can be large. Logs, configuration, entity attributes, calendar details, and camera images may contain sensitive information even though the tools are read-only.

Example arguments for `ha-history-get`:

```json
{
  "timestamp": "2026-01-01T00:00:00Z",
  "end_time": "2026-01-02T00:00:00Z",
  "entity_ids": ["sensor.living_room_temperature"],
  "no_attributes": true
}
```

## Home Assistant automations

Automation tools use the same `HA_URL` and `HA_TOKEN` as the light tools. Configuration operations use Home Assistant's UI/internal endpoint `/api/config/automation/config/<id>` (GET, POST, DELETE), which requires administrator access and may change between HA versions. These endpoints manage UI-editable automations in `automations.yaml`, not arbitrary YAML includes or packages.

- `ha-automation-list` returns loaded automation entities, their state, alias, and configuration `id` (or `null` if unavailable). It does not enumerate unloaded/invalid YAML configurations.
- Pass that configuration `id` to get/create/update/delete, **not** an `automation.*` entity ID. IDs must contain only letters, digits, underscores, or hyphens.
- Create and update both make a single POST. **Either can overwrite an existing ID or create a missing ID.** Their separation allows per-tool harness policies; it does not add existence checks or atomic create-only/update-only guarantees.
- Update replaces the whole configuration; read it first and preserve the fields you want to keep. An optional `config.id` must match the path ID.
- Input JSON Schema and local validation enforce the configuration envelope, field types, modes, IDs, and required trigger/action or blueprint structure. Both modern plural keys and legacy singular keys are accepted. HA performs the final integration-specific validation; its HTTP error details are returned as tool errors.
- Confirmation, authorization policies, and backups are left to the harness/caller. The tools do not add prompts, backups, or explicit reload calls. Mutation tools carry destructive annotations.

Example arguments for `ha-automation-create`:

```json
{
  "id": "llm_evening_light",
  "config": {
    "alias": "Evening light",
    "triggers": [{ "trigger": "sun", "event": "sunset" }],
    "actions": [{ "action": "light.turn_on", "target": { "entity_id": "light.kitchen" } }],
    "mode": "single"
  }
}
```

Run the mocked tests without Home Assistant credentials or network access (Node 22.6+):

```sh
node --experimental-strip-types --test examples/home-assistant/_automation.test.ts examples/home-assistant/_read.test.ts
```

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