const RESOURCES = ["repo", "issues", "pulls", "releases", "issue", "pull"] as const;
type Resource = (typeof RESOURCES)[number];

interface GitHubRepo {
  full_name?: string;
  description?: string | null;
  html_url?: string;
  stargazers_count?: number;
  forks_count?: number;
  language?: string | null;
  default_branch?: string;
  open_issues_count?: number;
}

interface GitHubIssue {
  number?: number;
  title?: string;
  state?: string;
  user?: { login?: string };
  html_url?: string;
  pull_request?: unknown;
}

interface GitHubRelease {
  tag_name?: string;
  name?: string | null;
  published_at?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
}

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "ScriptMCP-github-lookup",
  };

  const token = Deno.env.get("GITHUB_TOKEN");
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

async function githubGet(path: string): Promise<unknown> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: authHeaders(),
  });

  if (response.status === 404) {
    throw new Error(`GitHub resource not found: ${path}`);
  }
  if (response.status === 403 || response.status === 429) {
    throw new Error("GitHub API rate limit or permission error");
  }
  if (!response.ok) {
    throw new Error(`GitHub request failed: ${response.status} ${response.statusText}`);
  }

  return await response.json();
}

function clampPerPage(perPage: number | undefined): number {
  const value = perPage === undefined ? 10 : Math.floor(perPage);
  return Math.min(30, Math.max(1, value));
}

function formatIssue(item: GitHubIssue, kind?: "Issue" | "PR"): string {
  const label = kind ?? (item.pull_request ? "PR" : "Issue");
  const user = item.user?.login ?? "unknown";
  return `#${item.number} [${label}] ${item.title} (${item.state}) by ${user}\n  ${item.html_url}`;
}

function formatRelease(item: GitHubRelease): string {
  const flags = [
    item.draft ? "draft" : "",
    item.prerelease ? "prerelease" : "",
  ].filter(Boolean);
  const label = item.name || item.tag_name || "release";
  const extra = flags.length ? ` (${flags.join(", ")})` : "";
  return `${item.tag_name}: ${label}${extra} — ${item.published_at ?? ""}\n  ${item.html_url}`;
}

export default {
  name: "github-lookup",

  description:
    "Look up a GitHub repository, issues, pull requests, or releases. Use when the user asks about a public or token-accessible GitHub repo. Does not create or modify issues.",

  inputSchema: {
    type: "object",
    properties: {
      owner: {
        type: "string",
        description: "Repository owner or organization",
      },
      repo: {
        type: "string",
        description: "Repository name",
      },
      resource: {
        type: "string",
        description: "What to fetch: repo, issues, pulls, releases, issue, or pull",
      },
      number: {
        type: "number",
        description: "Issue or pull request number (required for issue and pull)",
      },
      state: {
        type: "string",
        description: "Filter issues/pulls: open, closed, or all (default open)",
      },
      per_page: {
        type: "number",
        description: "Page size for list endpoints (1-30, default 10)",
      },
    },
    required: ["owner", "repo", "resource"],
  },

  permissions: {
    net: ["api.github.com"],
    env: ["GITHUB_TOKEN"],
  },

  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },

  async run({
    owner,
    repo,
    resource,
    number,
    state = "open",
    per_page,
  }: {
    owner: string;
    repo: string;
    resource: string;
    number?: number;
    state?: string;
    per_page?: number;
  }) {
    const ownerName = owner.trim();
    const repoName = repo.trim();
    if (!ownerName || !repoName) {
      throw new Error("owner and repo are required");
    }
    if (!(RESOURCES as readonly string[]).includes(resource)) {
      throw new Error(
        `Unknown resource "${resource}". Use repo, issues, pulls, releases, issue, or pull.`,
      );
    }

    const encoded = `${encodeURIComponent(ownerName)}/${encodeURIComponent(repoName)}`;
    const perPage = clampPerPage(per_page);
    const issueState = ["open", "closed", "all"].includes(state) ? state : "open";

    switch (resource as Resource) {
      case "repo": {
        const data = (await githubGet(`/repos/${encoded}`)) as GitHubRepo;
        return [
          `${data.full_name ?? `${ownerName}/${repoName}`}`,
          data.description ?? "",
          `Stars: ${data.stargazers_count ?? 0} | Forks: ${data.forks_count ?? 0} | Open issues: ${data.open_issues_count ?? 0}`,
          `Language: ${data.language ?? "n/a"} | Default branch: ${data.default_branch ?? "n/a"}`,
          data.html_url ?? "",
        ].filter((line) => line.length > 0).join("\n");
      }
      case "issues": {
        const items = (await githubGet(
          `/repos/${encoded}/issues?state=${issueState}&per_page=${perPage}`,
        )) as GitHubIssue[];
        if (!items.length) {
          return `No issues found for ${ownerName}/${repoName}`;
        }
        return items.map(formatIssue).join("\n");
      }
      case "pulls": {
        const items = (await githubGet(
          `/repos/${encoded}/pulls?state=${issueState}&per_page=${perPage}`,
        )) as GitHubIssue[];
        if (!items.length) {
          return `No pull requests found for ${ownerName}/${repoName}`;
        }
        return items.map((item) => formatIssue(item, "PR")).join("\n");
      }
      case "releases": {
        const items = (await githubGet(
          `/repos/${encoded}/releases?per_page=${perPage}`,
        )) as GitHubRelease[];
        if (!items.length) {
          return `No releases found for ${ownerName}/${repoName}`;
        }
        return items.map(formatRelease).join("\n");
      }
      case "issue": {
        if (!number || number < 1) {
          throw new Error("number is required for resource \"issue\"");
        }
        const item = (await githubGet(`/repos/${encoded}/issues/${Math.floor(number)}`)) as GitHubIssue;
        return formatIssue(item);
      }
      case "pull": {
        if (!number || number < 1) {
          throw new Error("number is required for resource \"pull\"");
        }
        const item = (await githubGet(`/repos/${encoded}/pulls/${Math.floor(number)}`)) as GitHubIssue;
        return formatIssue(item, "PR");
      }
    }
  },
};
