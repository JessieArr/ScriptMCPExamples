const LANGUAGES = ["en", "de", "fr", "es", "ja", "zh", "pt", "ru", "it", "ar"] as const;
type Language = (typeof LANGUAGES)[number];

const USER_AGENT =
  "ScriptMCP-wikipedia-summary/1.0 (https://github.com/JessieArr/ScriptMCPExamples)";

interface WikiSummary {
  title?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
  type?: string;
}

export default {
  name: "wikipedia-summary",

  description:
    "Get the Wikipedia summary extract and page URL for a title. Use when the user wants a short factual overview of a topic. Supports a fixed set of language wikis.",

  inputSchema: {
    type: "object",
    properties: {
      title: {
        type: "string",
        description: "Article title (e.g. Deno (software))",
      },
      language: {
        type: "string",
        description: "Wiki language code: en, de, fr, es, ja, zh, pt, ru, it, or ar (default en)",
      },
    },
    required: ["title"],
  },

  permissions: {
    net: LANGUAGES.map((language) => `${language}.wikipedia.org`),
  },

  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },

  async run({ title, language = "en" }: { title: string; language?: string }) {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new Error("title is required");
    }
    if (!(LANGUAGES as readonly string[]).includes(language)) {
      throw new Error(
        `Unsupported language "${language}". Use ${LANGUAGES.join(", ")}.`,
      );
    }

    const lang = language as Language;
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
    });

    if (response.status === 404) {
      throw new Error(`No Wikipedia article found for "${trimmed}" (${lang})`);
    }
    if (!response.ok) {
      throw new Error(`Wikipedia request failed: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as WikiSummary;
    return {
      title: data.title ?? trimmed,
      extract: data.extract ?? "",
      url: data.content_urls?.desktop?.page ??
        `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(trimmed.replaceAll(" ", "_"))}`,
    };
  },
};
