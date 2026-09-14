import { join } from "node:path";
import { homeDir, isUnder, resolveUserPath } from "./_path.ts";

const DEFAULT_MAX_BYTES = 32 * 1024;
const HARD_CAP_BYTES = 256 * 1024;
const DENY_DIRS = [".ssh", ".gnupg", ".aws", ".config/gh"];
const DENY_HOME_FILES = [".netrc", ".npmrc"];

function isDenied(resolved: string): boolean {
  const home = (() => {
    try {
      return homeDir();
    } catch {
      return "";
    }
  })();

  if (home) {
    for (const file of DENY_HOME_FILES) {
      if (resolved === join(home, file)) {
        return true;
      }
    }
    for (const dir of DENY_DIRS) {
      if (isUnder(join(home, dir), resolved)) {
        return true;
      }
    }
  }

  return false;
}

function redact(text: string): string {
  return text
    .replace(
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
      "[REDACTED PRIVATE KEY]",
    )
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED AWS KEY]")
    .replace(/\bghp_[A-Za-z0-9]{20,}\b/g, "[REDACTED GITHUB TOKEN]")
    .replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, "[REDACTED GITHUB TOKEN]")
    .replace(/\bxox[baprs]-[A-Za-z0-9-]+\b/g, "[REDACTED SLACK TOKEN]");
}

export default {
  name: "safe-file-read",

  description:
    "Read a text file from the user's home directory with secret paths denied and common credentials redacted. Use when the user asks to inspect a home-directory file. Cannot read ~/.ssh, ~/.gnupg, ~/.aws, or similar secret stores.",

  inputSchema: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "Absolute path or ~/… path under the home directory",
      },
      maxBytes: {
        type: "number",
        description: "Max bytes to read (default 32768, hard cap 262144)",
      },
    },
    required: ["path"],
  },

  permissions: {
    read: {
      allow: ["~"],
      deny: [
        "~/.ssh/*",
        "~/.gnupg/*",
        "~/.aws/*",
        "~/.config/gh/*",
        "~/.netrc",
        "~/.npmrc",
      ],
    },
    env: ["HOME"],
  },

  annotations: {
    readOnlyHint: true,
  },

  async run({ path, maxBytes }: { path: string; maxBytes?: number }) {
    const resolved = resolveUserPath(path);
    if (!isUnder(homeDir(), resolved)) {
      throw new Error(`Path must be under the home directory: ${path}`);
    }
    if (isDenied(resolved)) {
      throw new Error(`Reading ${resolved} is blocked by this tool's deny list`);
    }

    const cap = Math.min(
      HARD_CAP_BYTES,
      Math.max(1, Math.floor(maxBytes ?? DEFAULT_MAX_BYTES)),
    );

    let file: Deno.FsFile;
    try {
      file = await Deno.open(resolved, { read: true });
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) {
        throw new Error(`File not found: ${path}`);
      }
      if (
        error instanceof Deno.errors.PermissionDenied ||
        error instanceof Deno.errors.NotCapable
      ) {
        throw new Error(`Deno denied read access to ${resolved}: ${error.message}`);
      }
      throw error;
    }

    try {
      const info = await file.stat();
      if (!info.isFile) {
        throw new Error("Path is not a regular file");
      }

      const toRead = Math.min(info.size, cap);
      const buffer = new Uint8Array(toRead);
      const bytesRead = await file.read(buffer) ?? 0;
      const content = redact(new TextDecoder().decode(buffer.subarray(0, bytesRead)));

      return {
        path: resolved,
        content,
        truncated: info.size > bytesRead,
        bytesRead,
      };
    } finally {
      file.close();
    }
  },
};
