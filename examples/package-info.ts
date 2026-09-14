const ECOSYSTEMS = ["npm", "crates", "pypi"] as const;
type Ecosystem = (typeof ECOSYSTEMS)[number];

const USER_AGENT = "ScriptMCP-package-info (https://github.com/JessieArr/ScriptMCPExamples)";

interface PackageInfo {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  description: string;
  license: string;
  homepage: string;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (response.status === 404) {
    throw new Error(`Package not found: ${url}`);
  }
  if (!response.ok) {
    throw new Error(`Registry request failed: ${response.status} ${response.statusText}`);
  }
  return await response.json();
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function npmInfo(name: string, version?: string): Promise<PackageInfo> {
  const encoded = name.startsWith("@")
    ? `@${encodeURIComponent(name.slice(1)).replace("%2F", "%2f")}`
    : encodeURIComponent(name);
  const data = (await fetchJson(`https://registry.npmjs.org/${encoded}`)) as {
    name?: string;
    description?: string;
    homepage?: string;
    license?: string;
    "dist-tags"?: { latest?: string };
    versions?: Record<string, { description?: string; license?: string; homepage?: string }>;
  };

  const latest = data["dist-tags"]?.latest ?? "";
  const chosen = version?.trim() || latest;
  const meta = chosen && data.versions?.[chosen] ? data.versions[chosen] : undefined;

  if (version?.trim() && !meta) {
    throw new Error(`npm package "${name}" has no version ${version}`);
  }

  return {
    ecosystem: "npm",
    name: data.name ?? name,
    version: chosen,
    description: meta?.description ?? data.description ?? "",
    license: asString(meta?.license ?? data.license),
    homepage: meta?.homepage ?? data.homepage ?? "",
  };
}

async function cratesInfo(name: string, version?: string): Promise<PackageInfo> {
  const encoded = encodeURIComponent(name);
  const data = (await fetchJson(`https://crates.io/api/v1/crates/${encoded}`)) as {
    crate?: {
      name?: string;
      description?: string;
      homepage?: string;
      repository?: string;
      newest_version?: string;
      max_stable_version?: string;
    };
    versions?: { num?: string; license?: string }[];
  };

  const crate = data.crate;
  if (!crate) {
    throw new Error(`Crate not found: ${name}`);
  }

  const latest = crate.max_stable_version ?? crate.newest_version ?? "";
  const chosen = version?.trim() || latest;
  const match = data.versions?.find((item) => item.num === chosen);
  if (version?.trim() && !match) {
    throw new Error(`crate "${name}" has no version ${version}`);
  }

  return {
    ecosystem: "crates",
    name: crate.name ?? name,
    version: chosen,
    description: crate.description ?? "",
    license: match?.license ?? "",
    homepage: crate.homepage || crate.repository || "",
  };
}

async function pypiInfo(name: string, version?: string): Promise<PackageInfo> {
  const encoded = encodeURIComponent(name);
  const url = version?.trim()
    ? `https://pypi.org/pypi/${encoded}/${encodeURIComponent(version.trim())}/json`
    : `https://pypi.org/pypi/${encoded}/json`;
  const data = (await fetchJson(url)) as {
    info?: {
      name?: string;
      version?: string;
      summary?: string;
      license?: string;
      home_page?: string;
      project_url?: string;
    };
  };

  const info = data.info;
  if (!info) {
    throw new Error(`PyPI package not found: ${name}`);
  }

  return {
    ecosystem: "pypi",
    name: info.name ?? name,
    version: info.version ?? version?.trim() ?? "",
    description: info.summary ?? "",
    license: info.license ?? "",
    homepage: info.home_page || info.project_url || "",
  };
}

export default {
  name: "package-info",

  description:
    "Look up a package on npm, crates.io, or PyPI: latest or requested version, description, license, and homepage. Use when the user asks about a published dependency.",

  inputSchema: {
    type: "object",
    properties: {
      ecosystem: {
        type: "string",
        description: "npm, crates, or pypi",
      },
      name: {
        type: "string",
        description: "Package name (npm scoped names like @scope/name are allowed)",
      },
      version: {
        type: "string",
        description: "Specific version (default: latest)",
      },
    },
    required: ["ecosystem", "name"],
  },

  permissions: {
    net: ["registry.npmjs.org", "crates.io", "pypi.org"],
  },

  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },

  async run({
    ecosystem,
    name,
    version,
  }: {
    ecosystem: string;
    name: string;
    version?: string;
  }) {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error("name is required");
    }
    if (!(ECOSYSTEMS as readonly string[]).includes(ecosystem)) {
      throw new Error(`Unknown ecosystem "${ecosystem}". Use npm, crates, or pypi.`);
    }

    switch (ecosystem as Ecosystem) {
      case "npm":
        return await npmInfo(trimmedName, version);
      case "crates":
        return await cratesInfo(trimmedName, version);
      case "pypi":
        return await pypiInfo(trimmedName, version);
    }
  },
};
