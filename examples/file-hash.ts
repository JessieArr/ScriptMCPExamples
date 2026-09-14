import { resolveReadablePath } from "./_path.ts";

const ALGORITHMS = ["SHA-256", "SHA-1", "SHA-512"] as const;
type Algorithm = (typeof ALGORITHMS)[number];

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export default {
  name: "file-hash",

  description:
    "Compute the SHA-256, SHA-1, or SHA-512 digest of a file in the scripts workspace or home directory. Use when the user needs an exact checksum.",

  inputSchema: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description:
          "File path: workspace-relative, absolute, or ~/… under the home directory",
      },
      algorithm: {
        type: "string",
        description: "SHA-256 (default), SHA-1, or SHA-512",
      },
    },
    required: ["path"],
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
    algorithm = "SHA-256",
  }: {
    path: string;
    algorithm?: string;
  }) {
    if (!(ALGORITHMS as readonly string[]).includes(algorithm)) {
      throw new Error(`Unknown algorithm "${algorithm}". Use SHA-256, SHA-1, or SHA-512.`);
    }

    const filePath = resolveReadablePath(path);
    let data: Uint8Array;
    try {
      data = await Deno.readFile(filePath);
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) {
        throw new Error(`File not found: ${path}`);
      }
      throw error;
    }

    const digest = await crypto.subtle.digest(
      algorithm as Algorithm,
      data as BufferSource,
    );
    return {
      path: filePath,
      algorithm,
      hex: toHex(digest),
      bytes: data.byteLength,
    };
  },
};
