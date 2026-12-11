import { createServerOnlyFn } from "@tanstack/react-start";
import {
  buildPhase1Query,
  buildPhase2Query,
  HONG_KONG_NEWS_DOMAINS,
  isHongKongRegion,
  isHongKongNewsUrl,
  mergeNewsSearchResults,
  type NewsSearchResult,
  buildNicheNewsSystemPrompt,
  buildNicheNewsUserPrompt,
  NICHE_NEWS_ARTICLE_COUNT,
} from "./news-query";

export type NewsProfile = {
  industry: string;
  product: string;
  region: string;
};

export type NicheArticle = {
  tag: string;
  headline: string;
  body: string;
  source_urls: string[];
  severe: boolean;
};

/** ONLY function that may call Tavily + LLM for niche news. API route only. */
export const generateNicheNews = createServerOnlyFn(
  async function generateNicheNews(
    userId: string,
    profile: NewsProfile,
    day: string, // YYYY-MM-DD
  ): Promise<{ articles: NicheArticle[] }> {
    const tavilyKey = process.env["TAVILY_API_KEY"];
    if (!tavilyKey) throw new Error("TAVILY_API_KEY is not configured");

    async function search(query: string, localOnly = false): Promise<NewsSearchResult[]> {
      const tavilyRes = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({
          api_key: tavilyKey,
          query,
          search_depth: "basic",
          include_answer: false,
          max_results: 8,
          ...(isHongKongRegion(profile.region) ? { time_range: "week" } : {}),
          ...(localOnly ? { include_domains: HONG_KONG_NEWS_DOMAINS } : {}),
        }),
      });
      if (!tavilyRes.ok) {
        throw new Error(`Tavily request failed (${tavilyRes.status})`);
      }

      const tavilyData = (await tavilyRes.json()) as {
        results?: Array<{ title?: string; url?: string; content?: string }>;
      };

      const hits = tavilyData.results ?? [];
      return mergeNewsSearchResults(localOnly ? hits.filter((r) => r.url && isHongKongNewsUrl(r.url)) : hits);
    }

    const hongKong = isHongKongRegion(profile.region);
    let localResults: NewsSearchResult[] = [];
    let results: NewsSearchResult[];
    if (hongKong) {
      try {
        localResults = await search(buildPhase1Query(profile), true);
      } catch {
        // A failed or timed-out local search gets exactly one unrestricted fallback.
      }
      results = localResults;
      if (localResults.length < 3) {
        try {
          results = mergeNewsSearchResults(localResults, await search(buildPhase2Query(profile)));
        } catch (error) {
          if (localResults.length === 0) throw error;
          // Keep usable local evidence if only the fallback failed.
        }
      }
    } else {
      results = await search(buildPhase2Query(profile));
    }
    const localUrls = new Set(localResults.map((r) => r.url));
    const sourceUrls = results
      .map((r) => r.url)
      .filter((u): u is string => Boolean(u))
      .slice(0, 8);

    const searchContext = results
      .map(
        (r, i) =>
          `[${i + 1}] ${localUrls.has(r.url) ? "Local phase 1: " : ""}${r.title}\nURL: ${r.url}\n${r.content.slice(0, 500)}`,
      )
      .join("\n\n")
      .slice(0, 12000);

    const llmKey = process.env["LLM_API_KEY"] ?? process.env["OPENAI_API_KEY"];
    if (!llmKey) throw new Error("LLM_API_KEY is not configured");

    const llmBase = (process.env["LLM_BASE_URL"] ?? "https://openrouter.ai/api/v1").replace(
      /\/$/,
      "",
    );
    const llmModel = process.env["LLM_MODEL"] ?? "openrouter/free";

    const llmHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${llmKey}`,
    };
    if (process.env["LLM_HTTP_REFERER"]) {
      llmHeaders["HTTP-Referer"] = process.env["LLM_HTTP_REFERER"];
    }
    if (process.env["LLM_APP_TITLE"]) {
      llmHeaders["X-Title"] = process.env["LLM_APP_TITLE"];
    }

    const baseMessages = [
      { role: "system" as const, content: buildNicheNewsSystemPrompt() },
      {
        role: "user" as const,
        content: buildNicheNewsUserPrompt({
          ...profile,
          preferLocal: hongKong,
          searchContext:
            searchContext || "No search hits; write cautious generic sector notes.",
        }),
      },
    ];

    async function chat(body: Record<string, unknown>) {
      return fetch(`${llmBase}/chat/completions`, {
        method: "POST",
        headers: llmHeaders,
        body: JSON.stringify(body),
      });
    }

    let llmRes = await chat({
      model: llmModel,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: baseMessages,
    });
    // Many free models reject response_format — retry without it.
    if (llmRes.status === 400) {
      llmRes = await chat({
        model: llmModel,
        temperature: 0.3,
        messages: baseMessages,
      });
    }
    if (!llmRes.ok) {
      throw new Error(`LLM request failed (${llmRes.status})`);
    }

    const llmData = (await llmRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = llmData.choices?.[0]?.message?.content ?? "{}";
        let parsed: {
      articles?: Array<{
        tag?: string;
        headline?: string;
        body?: string;
        severe?: boolean;
      }>;
    };
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      throw new Error("LLM returned invalid JSON");
    }

    const { severeUntilFrom } = await import("@/lib/severe");
    const severeUntil = severeUntilFrom();

    const articles: NicheArticle[] = (parsed.articles ?? [])
      .map((a) => ({
        tag: String(a.tag ?? "Market").slice(0, 40),
        headline: String(a.headline ?? "").trim().slice(0, 200),
        body: String(a.body ?? "").trim().slice(0, 2000),
        source_urls: sourceUrls,
        severe: a.severe === true,
      }))
      .filter((a) => a.headline && a.body)
      .slice(0, NICHE_NEWS_ARTICLE_COUNT);

    if (articles.length === 0) {
      throw new Error("No articles produced");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as import("@supabase/supabase-js").SupabaseClient;

    await db.from("niche_news").delete().eq("user_id", userId).eq("day", day);

        const { error: insertError } = await db.from("niche_news").insert(
      articles.map((a) => ({
        user_id: userId,
        day,
        tag: a.tag,
        headline: a.headline,
        body: a.body,
        source_urls: a.source_urls,
        severe: a.severe,
        severe_until: a.severe ? severeUntil : null,
      })),
    );
    if (insertError) throw new Error("Could not save niche news");

    return { articles };
  },
);
