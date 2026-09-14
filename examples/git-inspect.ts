import { WORKSPACE, resolveUserPath } from "./_path.ts";

const ACTIONS = ["status", "log", "diff", "branch", "show"] as const;
type Action = (typeof ACTIONS)[number];

// The git subprocess is not constrained by Deno's filesystem permissions.
// Confinement is the binary allowlist plus the inspect-only argv we build.

async function git(repo: string, args: string[]): Promise<string> {
  const command = new Deno.Command("git", {
    args: ["-C", repo, "--no-pager", ...args],
    stdout: "piped",
    stderr: "piped",
  });

  let output: Deno.CommandOutput;
  try {
    output = await command.output();
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) {
      throw new Error("git is not installed or not on PATH");
    }
    throw error;
  }

  const stdout = new TextDecoder().decode(output.stdout);
  const stderr = new TextDecoder().decode(output.stderr);
  if (!output.success) {
    throw new Error(stderr.trim() || `git ${args[0]} failed`);
  }
  return stdout.trimEnd();
}

function clampLimit(limit: number | undefined): number {
  const value = limit === undefined ? 20 : Math.floor(limit);
  return Math.min(100, Math.max(1, value));
}

export default {
  name: "git-inspect",

  description:
    "Inspect a git repository (status, log, diff, branches, or show a commit). Use for read-only git questions. Cannot commit, push, reset, or run arbitrary git commands.",

  inputSchema: {
    type: "object",
    properties: {
      action: {
        type: "string",
        description: "Inspect action: status, log, diff, branch, or show",
      },
      repo: {
        type: "string",
        description:
          "Path to the repository. Absolute, ~/…, or workspace-relative (default: the scripts workspace)",
      },
      ref: {
        type: "string",
        description: "Commit, branch, or range (for log, diff, and show)",
      },
      limit: {
        type: "number",
        description: "Max commits for log (1-100, default 20)",
      },
    },
    required: ["action"],
  },

  permissions: {
    run: ["git"],
    env: ["HOME"],
  },

  annotations: {
    readOnlyHint: true,
  },

  async run({
    action,
    repo,
    ref,
    limit,
  }: {
    action: string;
    repo?: string;
    ref?: string;
    limit?: number;
  }) {
    if (!(ACTIONS as readonly string[]).includes(action)) {
      throw new Error(`Unknown action "${action}". Use status, log, diff, branch, or show.`);
    }

    const cwd = resolveUserPath(repo ?? WORKSPACE, "repo");
    const trimmedRef = ref?.trim();

    switch (action as Action) {
      case "status":
        return await git(cwd, ["status", "--porcelain=v1", "-b"]);
      case "log": {
        const args = ["log", "-n", String(clampLimit(limit)), "--oneline"];
        if (trimmedRef) {
          args.push(trimmedRef);
        }
        return await git(cwd, args);
      }
      case "diff": {
        const args = ["diff"];
        if (trimmedRef) {
          args.push(trimmedRef);
        }
        return await git(cwd, args);
      }
      case "branch":
        return await git(cwd, ["branch", "-a"]);
      case "show":
        return await git(cwd, ["show", "--stat", trimmedRef || "HEAD"]);
    }
  },
};
