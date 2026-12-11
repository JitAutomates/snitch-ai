/** Fixed templates — only interpolate profile fields. */

export const HONG_KONG_NEWS_DOMAINS = [
  "scmp.com", "hk01.com", "thestandard.com.hk", "hongkongfp.com", "rthk.hk", "news.gov.hk",
] as const;

export function isHongKongRegion(region: string): boolean {
  return ["hong kong", "hk", "hong kong sar"].includes(region.trim().toLowerCase());
}

type NewsQueryProfile = { industry: string; product: string; region: string };

export function buildPhase1Query(input: NewsQueryProfile): string {
  return buildNicheNewsSearchQuery({ ...input, region: "Hong Kong" });
}

export function buildPhase2Query(input: NewsQueryProfile): string {
  return buildNicheNewsSearchQuery(
    isHongKongRegion(input.region) ? { ...input, region: "Hong Kong" } : input,
  );
}

export type NewsSearchResult = { title: string; url: string; content: string };

/** Ignore empty evidence and deduplicate in input order, preserving local priority. */
export function mergeNewsSearchResults(
  ...groups: Array<Array<{ title?: string; url?: string; content?: string }>>
): NewsSearchResult[] {
  const urls = new Set<string>();
  const titles = new Set<string>();
  const merged: NewsSearchResult[] = [];
  for (const result of groups.flat()) {
    const title = result.title?.trim();
    const url = result.url?.trim();
    const content = result.content?.trim();
    if (!title || !url || !content) continue;
    let parsed: URL;
    try { parsed = new URL(url); } catch { continue; }
    if (!["https:", "http:"].includes(parsed.protocol)) continue;
    parsed.hash = "";
    const urlKey = parsed.href.replace(/\/$/, "");
    const titleKey = title.toLowerCase().replace(/\s+/g, " ");
    if (urls.has(urlKey) || titles.has(titleKey)) continue;
    urls.add(urlKey);
    titles.add(titleKey);
    merged.push({ title, url, content });
    if (merged.length === 8) break;
  }
  return merged;
}

export function isHongKongNewsUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return HONG_KONG_NEWS_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch { return false; }
}

export function buildNicheNewsSearchQuery(input: {
  industry: string;
  product: string;
  region: string;
}): string {
  const { industry, product, region } = input;
  const originalQuery = (
    `${industry} startup news ${region} ` +
    `${product} competitors funding regulation market ` +
    `last 7 days`
  );
  return region === "Hong Kong"
    ? `${originalQuery}\nCheck hk01.com, scmp.com, thestandard.com.hk, and hongkongfp.com, rthk.hk, and news.gov.hk first before moving to international news.`
    : originalQuery;
}

export function buildNicheNewsSystemPrompt(): string {
  return (
    `You write short niche news for Hong Kong startup founders. ` +
    `Output ONLY valid JSON: {"articles":[{"tag":"Funding|Policy|Market|Talent|Competition","headline":"...","body":"...","severe":false}]}. ` +
    `Exactly 3 articles. Headlines under 110 characters. Body 2-4 sentences, factual tone, no hype. ` +
    `Set severe=true ONLY for unusually high-impact items (major funding, regulation that blocks the product, large competitor collapse/acquisition, sudden market shock). Default severe=false. Most articles must not be severe. ` +
    `Use only the provided search snippets; if weak evidence, stay cautious and severe=false. No markdown.`
  );
}

export function buildNicheNewsUserPrompt(input: {
  industry: string;
  product: string;
  region: string;
  searchContext: string;
  preferLocal?: boolean;
}): string {
  return (
    `Industry: ${input.industry}\n` +
    `Product: ${input.product}\n` +
    `Region focus: ${input.region}\n\n` +
    `Search material:\n${input.searchContext}\n\n` +
    `Write 3 niche news articles relevant to this founder.` +
    (input.preferLocal
      ? ` Prefer citing the material marked Local phase 1 when relevant to the industry and product. Do not invent local stories or use unrelated stories just because they are local.`
      : "")
  );
}

export const NICHE_NEWS_ARTICLE_COUNT = 3;
