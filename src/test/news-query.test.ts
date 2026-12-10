import { describe, expect, it } from "vitest";
import { buildNicheNewsSearchQuery } from "../server/news/news-query";

const profile = { industry: "Software", product: "Analytics", region: "Hong Kong" };
const localRule = "Check hk01.com, scmp.com, thestandard.com.hk, and hongkongfp.com, rthk.hk, and news.gov.hk first before moving to international news.";

describe("Tavily niche news region selection", () => {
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