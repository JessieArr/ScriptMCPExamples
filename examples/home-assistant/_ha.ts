const TIMEOUT_MS = 5000;

export const haPermissions = {
  // HA_URL is only known at runtime, so the host cannot be listed in advance.
  net: ["*"],
  env: ["HA_TOKEN", "HA_URL"],
};

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

export function haEndpoint(path = ""): string {
  let parsed: URL;
  try {
    parsed = new URL(requiredEnv("HA_URL"));
  } catch {
    throw new Error("HA_URL must be an absolute URL, for example http://192.168.1.10:8123");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("HA_URL must use http or https");
  }
  if (!parsed.port) {
    throw new Error("HA_URL must include a port, for example http://192.168.1.10:8123");
  }

  const suffix = path.replace(/^\/+/, "");
  return suffix ? `${parsed.origin}/api/${suffix}` : `${parsed.origin}/api/`;
}

export function lightEntityId(entityId: string): string {
  const trimmed = entityId.trim();
  if (!/^light\.[a-z0-9_]+$/.test(trimmed)) {
    throw new Error("entity_id must look like light.kitchen");
  }
  return trimmed;
}

export async function haFetch(
  path: string,
  init?: { method?: string; body?: unknown; responseType?: "json" | "text" | "image" },
): Promise<{ url: string; status: number; ok: boolean; body: unknown }> {
  const token = requiredEnv("HA_TOKEN");
  const url = haEndpoint(path);
  const hasBody = init?.body !== undefined;

  let response: Response;
  try {
    response = await fetch(url, {
      method: init?.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: init?.responseType === "image" ? "image/*" : init?.responseType === "text" ? "text/plain" : "application/json",
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
      },
      body: hasBody ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "request failed";
    throw new Error(`Home Assistant request failed: ${message}`);
  }

  let body: unknown = null;
  if (init?.responseType === "text") {
    body = await response.text();
  } else if (init?.responseType === "image" && response.ok) {
    const mimeType = response.headers.get("Content-Type")?.split(";")[0].trim();
    if (!mimeType?.startsWith("image/")) {
      throw new Error("Home Assistant returned a non-image camera response");
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    // Encode in chunks to avoid exceeding the argument limit for large images.
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    body = { mimeType, data: btoa(binary), encoding: "base64" };
  } else {
    try {
      body = await response.json();
    } catch {
      body = null;
    }
  }

  return { url, status: response.status, ok: response.ok, body };
}
