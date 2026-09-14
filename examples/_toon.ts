/**
 * Encode JSON values as TOON (Token-Oriented Object Notation).
 * https://github.com/toon-format/spec
 *
 * Covers primitives, objects, primitive arrays, tabular object arrays,
 * and hyphen lists for mixed arrays. No remote imports (introspect is read-only).
 */

export function jsonToToon(json: string): string {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error("Invalid JSON");
  }
  return encodeToon(value);
}

export function encodeToon(value: unknown): string {
  const lines: string[] = [];
  writeRoot(lines, value);
  return lines.join("\n");
}

function writeRoot(lines: string[], value: unknown): void {
  if (isPlainObject(value)) {
    writeObject(lines, value, 0);
    return;
  }
  if (Array.isArray(value)) {
    writeArray(lines, value, 0, "");
    return;
  }
  lines.push(encodePrimitive(value));
}

function writeObject(lines: string[], value: Record<string, unknown>, depth: number): void {
  for (const [key, child] of Object.entries(value)) {
    writeField(lines, encodeKey(key), child, depth);
  }
}

function writeField(lines: string[], key: string, value: unknown, depth: number): void {
  const pad = indent(depth);
  if (Array.isArray(value)) {
    writeArray(lines, value, depth, `${pad}${key}`);
    return;
  }
  if (isPlainObject(value)) {
    lines.push(`${pad}${key}:`);
    writeObject(lines, value, depth + 1);
    return;
  }
  lines.push(`${pad}${key}: ${encodePrimitive(value)}`);
}

function writeArray(
  lines: string[],
  value: unknown[],
  depth: number,
  keyPrefix: string,
): void {
  const header = keyPrefix ? `${keyPrefix}[${value.length}]` : `[${value.length}]`;

  if (isTabular(value)) {
    const keys = Object.keys(value[0]);
    lines.push(`${header}{${keys.map(encodeKey).join(",")}}:`);
    for (const row of value) {
      lines.push(
        `${indent(depth + 1)}${keys.map((key) => encodePrimitive(row[key])).join(",")}`,
      );
    }
    return;
  }

  if (value.every(isPrimitive)) {
    const body = value.map(encodePrimitive).join(",");
    lines.push(body ? `${header}: ${body}` : `${header}:`);
    return;
  }

  lines.push(`${header}:`);
  for (const item of value) {
    if (isPrimitive(item)) {
      lines.push(`${indent(depth + 1)}- ${encodePrimitive(item)}`);
      continue;
    }
    if (Array.isArray(item)) {
      const nested: string[] = [];
      writeArray(nested, item, depth + 1, "");
      attachListItem(lines, nested, depth + 1);
      continue;
    }
    if (isPlainObject(item)) {
      const nested: string[] = [];
      writeObject(nested, item, depth + 1);
      attachListItem(lines, nested, depth + 1);
      continue;
    }
    lines.push(`${indent(depth + 1)}- ${encodePrimitive(null)}`);
  }
}

function attachListItem(lines: string[], nested: string[], itemDepth: number): void {
  if (nested.length === 0) {
    lines.push(`${indent(itemDepth)}-`);
    return;
  }
  const first = nested[0].trimStart();
  lines.push(`${indent(itemDepth)}- ${first}`);
  const extra = indent(itemDepth + 1).length - indent(itemDepth).length;
  for (const line of nested.slice(1)) {
    lines.push(`${" ".repeat(extra)}${line}`);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPrimitive(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function isTabular(value: unknown[]): value is Record<string, unknown>[] {
  if (value.length === 0 || !value.every(isPlainObject)) {
    return false;
  }
  const keys = Object.keys(value[0]);
  if (keys.length === 0) {
    return false;
  }
  return value.every((row) => {
    const rowKeys = Object.keys(row);
    return (
      rowKeys.length === keys.length &&
      keys.every((key) => Object.hasOwn(row, key) && isPrimitive(row[key]))
    );
  });
}

function encodeKey(key: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : quote(key);
}

function encodePrimitive(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "null";
  }
  const text = String(value);
  return needsQuotes(text) ? quote(text) : text;
}

function needsQuotes(text: string): boolean {
  if (text === "") {
    return true;
  }
  if (/^\s|\s$/.test(text)) {
    return true;
  }
  if (/[",:\[\]{}\\\n\r\t]/.test(text)) {
    return true;
  }
  if (/^(true|false|null)$/i.test(text)) {
    return true;
  }
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(text)) {
    return true;
  }
  return false;
}

function quote(value: string): string {
  return `"${value.replaceAll("\\", "\\\\").replaceAll("\"", "\\\"")}"`;
}

function indent(depth: number): string {
  return "  ".repeat(depth);
}
