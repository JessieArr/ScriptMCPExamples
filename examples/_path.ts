import { isAbsolute, relative, resolve } from "node:path";

/** Scripts directory. `_path.ts` lives next to the tools, so this matches `${workspace}`. */
export const WORKSPACE = import.meta.dirname ?? ".";

export function homeDir(): string {
  const home = Deno.env.get("HOME");
  if (!home) {
    throw new Error("HOME is not set; pass an absolute path instead of ~");
  }
  return home;
}

/**
 * Expand `~` / `~/…`, then resolve relative paths against the scripts workspace.
 * Absolute paths are normalized. `~` is a shell convention; Deno does not expand it.
 */
export function resolveUserPath(input: string, label = "path"): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error(`${label} is required`);
  }

  let expanded = trimmed;
  if (trimmed === "~" || trimmed.startsWith("~/")) {
    const rest = trimmed === "~" ? "" : trimmed.slice(2).replace(/^\/+/, "").trim();
    expanded = rest ? resolve(homeDir(), rest) : resolve(homeDir());
  }

  const resolved = isAbsolute(expanded) ? resolve(expanded) : resolve(WORKSPACE, expanded);
  if (resolved.startsWith("-")) {
    throw new Error(`Invalid ${label}`);
  }
  return resolved;
}

export function isUnder(root: string, path: string): boolean {
  const rel = relative(resolve(root), path);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

export function workspaceAndHomeRoots(): string[] {
  const roots = [resolve(WORKSPACE)];
  try {
    roots.push(resolve(homeDir()));
  } catch {
    // HOME unset: absolute workspace paths still work
  }
  return roots;
}

/** Resolve a user path and require it to sit under the workspace or `$HOME`. */
export function resolveReadablePath(input: string, label = "path"): string {
  const resolved = resolveUserPath(input, label);
  if (!workspaceAndHomeRoots().some((root) => isUnder(root, resolved))) {
    throw new Error(`${label} must be inside the workspace or home directory: ${input}`);
  }
  return resolved;
}
