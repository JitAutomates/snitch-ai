import { describe, expect, it } from "vitest";
import { buildNicheNewsSearchQuery, buildPhase1Query, buildPhase2Query, isHongKongRegion, mergeNewsSearchResults } from "../server/news/news-query";

const profile = { industry: "Software", product: "Analytics", region: "Hong Kong" };
const localRule = "Check hk01.com, scmp.com, thestandard.com.hk, and hongkongfp.com, rthk.hk, and news.gov.hk first before moving to international news.";

describe("Tavily niche news region selection", () => {
  it.each(["Hong Kong", "HK", "Hong Kong SAR", "hong kong"])("recognizes local-search region %s", (region) => {
    expect(isHongKongRegion(region)).toBe(true);
    expect(buildPhase1Query({ ...profile, region })).toContain("startup news Hong Kong");
    expect(buildPhase2Query({ ...profile, region })).not.toContain("site:");
  });

  it("does not classify other markets as Hong Kong", () => {
    expect(isHongKongRegion("Singapore")).toBe(false);
    expect(buildPhase2Query({ ...profile, region: "Singapore" })).toBe(buildNicheNewsSearchQuery({ ...profile, region: "Singapore" }));
  });

  it("deduplicates URL fragments and titles while rejecting incomplete evidence", () => {
    expect(mergeNewsSearchResults([
      { title: "Local story", url: "https://scmp.com/a", content: "Evidence" },
      { title: "Different title", url: "https://scmp.com/a#fragment", content: "Duplicate" },
      { title: " LOCAL STORY ", url: "https://example.com/b", content: "Duplicate title" },
      { title: "No snippet", url: "https://example.com/c", content: "" },
      { title: "Bad URL", url: "not a url", content: "Evidence" },
    ])).toEqual([{ title: "Local story", url: "https://scmp.com/a", content: "Evidence" }]);
  });

  it("retains the original Hong Kong query and appends only the local-outlet rule", () => {
    expect(buildNicheNewsSearchQuery(profile)).toBe(
      `Software startup news Hong Kong Analytics competitors funding regulation market last 7 days\n${localRule}`,
    );
  });

  it.each(["Singapore", "United Kingdom", "Global", "hong kong", "Hong Kong SAR", ""])(
    "keeps the original query unchanged for region %s",
    (region) => {
      expect(buildNicheNewsSearchQuery({ ...profile, region })).toBe(
        `Software startup news ${region} Analytics competitors funding regulation market last 7 days`,
      );
    },
  );

  it("uses the current profile region without retaining a previous local-outlet preference", () => {
    expect(buildNicheNewsSearchQuery(profile)).toContain(localRule);
    expect(buildNicheNewsSearchQuery({ ...profile, region: "Singapore" })).not.toContain(localRule);
    expect(buildNicheNewsSearchQuery(profile)).toContain(localRule);
  });
});