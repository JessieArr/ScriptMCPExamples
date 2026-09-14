import { resolveReadablePath } from "./_path.ts";

const BLOCKED =
  /\b(ATTACH|PRAGMA|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|REPLACE\s+INTO|VACUUM|REINDEX)\b/i;

function assertSelectOnly(sql: string): string {
  const trimmed = sql.trim();
  if (!trimmed) {
    throw new Error("sql is required");
  }

  const withoutTrailing = trimmed.endsWith(";")
    ? trimmed.slice(0, -1).trimEnd()
    : trimmed;

  if (withoutTrailing.includes(";")) {
    throw new Error("Only a single SQL statement is allowed");
  }
  if (BLOCKED.test(withoutTrailing)) {
    throw new Error("Only read-only SELECT/WITH queries are allowed");
  }

  const keyword = withoutTrailing.split(/\s+/, 1)[0]?.toUpperCase();
  if (keyword !== "SELECT" && keyword !== "WITH") {
    throw new Error("Query must start with SELECT or WITH");
  }

  return withoutTrailing;
}

export default {
  name: "sqlite-select",

  description:
    "Run a read-only SELECT (or WITH) query against a SQLite database in the scripts workspace or home directory. Use for exact answers from local tabular data. Cannot modify the database or attach other files.",

  inputSchema: {
    type: "object",
    properties: {
      db: {
        type: "string",
        description:
          "SQLite database path: workspace-relative, absolute, or ~/… under the home directory",
      },
      sql: {
        type: "string",
        description: "A single SELECT or WITH statement",
      },
    },
    required: ["db", "sql"],
  },

  permissions: {
    run: ["sqlite3"],
    read: ["${workspace}", "~"],
    env: ["HOME"],
  },

  annotations: {
    readOnlyHint: true,
  },

  async run({ db, sql }: { db: string; sql: string }) {
    const dbPath = resolveReadablePath(db, "db");
    const query = assertSelectOnly(sql);

    try {
      await Deno.stat(dbPath);
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) {
        throw new Error(`Database not found: ${db}`);
      }
      throw error;
    }

    const command = new Deno.Command("sqlite3", {
      args: ["-readonly", "-json", dbPath, query],
      stdout: "piped",
      stderr: "piped",
    });

    let output: Deno.CommandOutput;
    try {
      output = await command.output();
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) {
        throw new Error("sqlite3 is not installed or not on PATH");
      }
      throw error;
    }

    const stdout = new TextDecoder().decode(output.stdout);
    const stderr = new TextDecoder().decode(output.stderr);
    if (!output.success) {
      throw new Error(stderr.trim() || "sqlite3 query failed");
    }

    const trimmed = stdout.trim();
    if (!trimmed) {
      return [];
    }

    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  },
};
