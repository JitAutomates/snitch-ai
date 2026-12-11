// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), from: vi.fn(), insert: vi.fn(), eq: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerOnlyFn: (fn: unknown) => fn }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { generateNicheNews } from "../server/news/generate-niche-news";
import { HONG_KONG_NEWS_DOMAINS } from "../server/news/news-query";

const profile = { industry: "Software", product: "Analytics", region: "Hong Kong" };
const hit = (i: number, domain = "scmp.com") => ({ title: `Story ${i}`, url: `https://${domain}/story/${i}`, content: `Analytics market news ${i}` });
const llm = () => Response.json({ choices: [{ message: { content: JSON.stringify({ articles: Array.from({ length: 3 }, (_, i) => ({ tag: "Market", headline: `Headline ${i}`, body: "Evidence-based body", severe: false })) }) } }] });
const body = (i: number) => JSON.parse(String(mocks.fetch.mock.calls[i]?.[1]?.body));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("TAVILY_API_KEY", "test-key");
  vi.stubEnv("LLM_API_KEY", "test-key");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.eq.mockReturnValue({ eq: mocks.eq });
  mocks.from.mockReturnValue({ delete: () => ({ eq: mocks.eq }), insert: mocks.insert });
  mocks.insert.mockResolvedValue({ error: null });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("two-phase niche news generation", () => {
  it.each(["Hong Kong", "HK", "Hong Kong SAR"])("uses only the local search with sufficient evidence for %s", async (region) => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ results: [hit(1), hit(2), hit(3)] })).mockResolvedValueOnce(llm());
    const { articles } = await generateNicheNews("owner", { ...profile, region }, "2026-12-11");
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(body(0)).toMatchObject({ include_domains: [...HONG_KONG_NEWS_DOMAINS], max_results: 8, time_range: "week" });
    expect(body(0).query).toContain("Software startup news Hong Kong Analytics");
    expect(body(1).messages[1].content).toContain("Local phase 1: Story 1");
    expect(articles[0]?.source_urls).toEqual([hit(1).url, hit(2).url, hit(3).url]);
    expect(mocks.insert).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ user_id: "owner", day: "2026-12-11" })]));
  });

  it("falls back below three usable unique local hits, keeps local first and caps/deduplicates sources", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ results: [hit(1), hit(1), { ...hit(2), content: " " }, hit(99, "international.example")] }))
      .mockResolvedValueOnce(Response.json({ results: [hit(1), ...Array.from({ length: 12 }, (_, i) => hit(i + 2, "international.example"))] }))
      .mockResolvedValueOnce(llm());
    const { articles } = await generateNicheNews("owner", profile, "2026-12-11");
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    expect(body(1)).not.toHaveProperty("include_domains");
    expect(body(1).query).not.toContain("site:");
    expect(articles[0]?.source_urls).toHaveLength(8);
    expect(articles[0]?.source_urls[0]).toBe(hit(1).url);
    expect(articles[0]?.source_urls).not.toContain(hit(99, "international.example").url);
    expect(body(2).messages[1].content).toContain("Do not invent local stories");
  });

  it.each(["Singapore", "United Kingdom", "Global"])("keeps one unchanged unrestricted query for %s", async (region) => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ results: [hit(1, "example.com")] })).mockResolvedValueOnce(llm());
    await generateNicheNews("owner", { ...profile, region }, "2026-12-11");
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(body(0).query).toBe(`Software startup news ${region} Analytics competitors funding regulation market last 7 days`);
    expect(body(0)).not.toHaveProperty("include_domains");
    expect(body(0)).not.toHaveProperty("time_range");
    expect(body(1).messages[1].content).not.toContain("Local phase 1");
  });

  it.each(["denied", "timeout"])("tries fallback after local search %s", async (failure) => {
    if (failure === "denied") mocks.fetch.mockResolvedValueOnce(new Response("denied", { status: 403 }));
    else mocks.fetch.mockRejectedValueOnce(new Error("timeout"));
    mocks.fetch.mockResolvedValueOnce(Response.json({ results: [hit(1, "example.com")] })).mockResolvedValueOnce(llm());
    await expect(generateNicheNews("owner", profile, "2026-12-11")).resolves.toHaveProperty("articles");
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    expect(body(1)).not.toHaveProperty("include_domains");
  });

  it("throws the existing provider error when both searches fail, without LLM or writes", async () => {
    mocks.fetch.mockResolvedValue(new Response("failed", { status: 503 }));
    await expect(generateNicheNews("owner", profile, "2026-12-11")).rejects.toThrow("Tavily request failed (503)");
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("retains usable local evidence when the fallback fails", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ results: [hit(1)] }))
      .mockResolvedValueOnce(new Response("failed", { status: 503 }))
      .mockResolvedValueOnce(llm());
    const { articles } = await generateNicheNews("owner", profile, "2026-12-11");
    expect(articles[0]?.source_urls).toEqual([hit(1).url]);
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  });
});