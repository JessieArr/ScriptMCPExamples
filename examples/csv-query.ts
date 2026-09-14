import { resolveReadablePath } from "./_path.ts";
import { encodeToon } from "./_toon.ts";

const FILTER_OPS = ["eq", "contains", "gt", "lt"] as const;
type FilterOp = (typeof FILTER_OPS)[number];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") {
        rows.push(row);
      }
      row = [];
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (inQuotes) {
    throw new Error("Unclosed quoted field in CSV");
  }

  row.push(field);
  if (row.length > 1 || row[0] !== "") {
    rows.push(row);
  }
  return rows;
}

function matchesFilter(value: string, op: FilterOp, expected: string): boolean {
  switch (op) {
    case "eq":
      return value === expected;
    case "contains":
      return value.includes(expected);
    case "gt":
    case "lt": {
      const left = Number(value);
      const right = Number(expected);
      if (Number.isFinite(left) && Number.isFinite(right)) {
        return op === "gt" ? left > right : left < right;
      }
      const cmp = value.localeCompare(expected);
      return op === "gt" ? cmp > 0 : cmp < 0;
    }
  }
}

export default {
  name: "csv-query",

  description:
    "Query a CSV file in the scripts workspace or home directory: select columns, filter rows, and limit results. Use when the user wants exact tabular data from a local CSV. Set toon=true to return TOON instead of JSON.",

  inputSchema: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description:
          "CSV path: workspace-relative, absolute, or ~/… under the home directory",
      },
      columns: {
        type: "array",
        items: { type: "string" },
        description: "Column names to include (default: all)",
      },
      filter: {
        type: "object",
        description: "Optional row filter",
        properties: {
          column: {
            type: "string",
            description: "Column to test",
          },
          op: {
            type: "string",
            description: "eq, contains, gt, or lt",
          },
          value: {
            type: "string",
            description: "Value to compare against",
          },
        },
        required: ["column", "op", "value"],
      },
      limit: {
        type: "number",
        description: "Max rows to return (default 50, max 1000)",
      },
      toon: {
        type: "boolean",
        description: "If true, return TOON text instead of structured JSON (default false)",
      },
    },
    required: ["path"],
  },

  outputSchema: {
    type: "object",
    properties: {
      columns: {
        type: "array",
        items: { type: "string" },
      },
      rows: {
        type: "array",
        items: {
          type: "object",
        },
      },
      rowCount: {
        type: "integer",
      },
    },
    required: ["columns", "rows", "rowCount"],
  },

  permissions: {
    read: ["${workspace}", "~"],
    env: ["HOME"],
  },

  annotations: {
    readOnlyHint: true,
    idempotentHint: true,
  },

  async run({
    path,
    columns,
    filter,
    limit,
    toon = false,
  }: {
    path: string;
    columns?: string[];
    filter?: { column: string; op: string; value: string };
    limit?: number;
    toon?: boolean;
  }) {
    const filePath = resolveReadablePath(path);
    let text: string;
    try {
      text = await Deno.readTextFile(filePath);
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) {
        throw new Error(`CSV not found: ${path}`);
      }
      throw error;
    }

    const table = parseCsv(text);
    if (table.length === 0) {
      const empty = { columns: [], rows: [], rowCount: 0 };
      return toon ? encodeToon(empty) : empty;
    }

    const header = table[0];
    const selected = columns?.length ? columns : header;

    for (const column of selected) {
      if (!header.includes(column)) {
        throw new Error(`Unknown column "${column}". Available: ${header.join(", ")}`);
      }
    }

    if (filter) {
      if (!(FILTER_OPS as readonly string[]).includes(filter.op)) {
        throw new Error(`Unknown filter op "${filter.op}". Use eq, contains, gt, or lt.`);
      }
      if (!header.includes(filter.column)) {
        throw new Error(`Unknown filter column "${filter.column}"`);
      }
    }

    const maxRows = Math.min(1000, Math.max(1, Math.floor(limit ?? 50)));
    const rows: Record<string, string>[] = [];

    for (const cells of table.slice(1)) {
      const record: Record<string, string> = {};
      for (let i = 0; i < header.length; i++) {
        record[header[i]] = cells[i] ?? "";
      }

      if (filter) {
        const value = record[filter.column] ?? "";
        if (!matchesFilter(value, filter.op as FilterOp, filter.value)) {
          continue;
        }
      }

      const projected: Record<string, string> = {};
      for (const column of selected) {
        projected[column] = record[column] ?? "";
      }
      rows.push(projected);
      if (rows.length >= maxRows) {
        break;
      }
    }

    const result = {
      columns: selected,
      rows,
      rowCount: rows.length,
    };
    return toon ? encodeToon(result) : result;
  },
};
