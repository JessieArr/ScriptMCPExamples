import { join } from "node:path";

const WORKSPACE = import.meta.dirname ?? ".";
const NOTES_DIR = join(WORKSPACE, "notes");
const NAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const ACTIONS = ["list", "get", "put", "append"] as const;
type Action = (typeof ACTIONS)[number];

function notePath(name: string): string {
  const trimmed = name.trim();
  if (!NAME_PATTERN.test(trimmed)) {
    throw new Error(
      "Note name must be a single filename using letters, digits, '.', '_' or '-'",
    );
  }
  return join(NOTES_DIR, trimmed);
}

async function ensureNotesDir(): Promise<void> {
  await Deno.mkdir(NOTES_DIR, { recursive: true });
}

export default {
  name: "workspace-notes",

  description:
    "List, read, write, or append notes stored under the scripts workspace notes/ folder. Use to persist short facts, decisions, or scratch notes across turns. Cannot write outside notes/.",

  inputSchema: {
    type: "object",
    properties: {
      action: {
        type: "string",
        description: "list, get, put, or append",
      },
      name: {
        type: "string",
        description: "Note filename (required for get, put, append)",
      },
      content: {
        type: "string",
        description: "Note body (required for put and append)",
      },
    },
    required: ["action"],
  },

  permissions: {
    read: ["${workspace}/notes", "${workspace}/notes/*"],
    write: ["${workspace}/notes", "${workspace}/notes/*"],
  },

  annotations: {
    destructiveHint: true,
  },

  async run({
    action,
    name,
    content,
  }: {
    action: string;
    name?: string;
    content?: string;
  }) {
    if (!(ACTIONS as readonly string[]).includes(action)) {
      throw new Error(`Unknown action "${action}". Use list, get, put, or append.`);
    }

    switch (action as Action) {
      case "list": {
        try {
          const entries: string[] = [];
          for await (const entry of Deno.readDir(NOTES_DIR)) {
            if (entry.isFile) {
              entries.push(entry.name);
            }
          }
          entries.sort();
          return entries.length ? entries.join("\n") : "(no notes)";
        } catch (error) {
          if (error instanceof Deno.errors.NotFound) {
            return "(no notes)";
          }
          throw error;
        }
      }
      case "get": {
        if (!name?.trim()) {
          throw new Error("name is required for get");
        }
        try {
          return await Deno.readTextFile(notePath(name));
        } catch (error) {
          if (error instanceof Deno.errors.NotFound) {
            throw new Error(`Note "${name.trim()}" not found`);
          }
          throw error;
        }
      }
      case "put":
      case "append": {
        if (!name?.trim()) {
          throw new Error(`name is required for ${action}`);
        }
        if (content === undefined || content.length === 0) {
          throw new Error(`content is required for ${action}`);
        }
        await ensureNotesDir();
        const path = notePath(name);
        if (action === "put") {
          await Deno.writeTextFile(path, content);
          return `Wrote ${name.trim()} (${content.length} characters)`;
        }
        await Deno.writeTextFile(path, content, { append: true });
        return `Appended to ${name.trim()} (${content.length} characters)`;
      }
    }
  },
};
