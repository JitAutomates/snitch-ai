import { describe, expect, it } from "vitest";
import { ManualCompetitorInput } from "@/lib/manual-competitors";

describe("manual competitor input", () => {
  it("trims names and normalizes a public HTTPS company URL", () => {
    expect(ManualCompetitorInput.parse({ name: "  Acme  ", company_url: "https://acme.com#contact" })).toEqual({ name: "Acme", company_url: "https://acme.com/" });
  });
  it.each(["", "http://acme.com", "javascript:alert(1)", "https://127.0.0.1", "https://localhost", "https://foo.internal", "https://linkedin.com/company/acme", "https://m.facebook.com", "https://user:pass@acme.com", "https://acme.com:8443"])("rejects unsafe or non-HTTPS website %s", (company_url) => {
    expect(ManualCompetitorInput.safeParse({ name: "Acme", company_url }).success).toBe(false);
  });
  it.each(["", "   ", "a".repeat(121)])("rejects invalid company name", (name) => {
    expect(ManualCompetitorInput.safeParse({ name, company_url: "https://acme.com" }).success).toBe(false);
  });
  it("rejects caller-supplied ownership or plan fields", () => {
    expect(ManualCompetitorInput.safeParse({ name: "Acme", company_url: "https://acme.com", user_id: "other", plan: "premium" }).success).toBe(false);
  });
});
