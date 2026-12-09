// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { trustedAppOrigin } from "@/server/app-origin.server";
import { appOrigin } from "@/server/stripe";

afterEach(() => vi.unstubAllEnvs());

describe("trusted redirect origins", () => {
  it("ignores caller-controlled hosts when configuration is absent", () => {
    vi.stubEnv("SNITCH_APP_URL", undefined);
    expect(trustedAppOrigin()).toBe("https://snitchv1.lovable.app");
    expect(appOrigin(new Request("https://attacker.invalid/api/stripe/portal", {
      headers: { Host: "attacker.invalid", "X-Forwarded-Host": "attacker.invalid" },
    }))).toBe("https://snitchv1.lovable.app");
  });
  it("uses only the origin of the trusted deployment URL", () => {
    vi.stubEnv("SNITCH_APP_URL", "https://snitch.example/settings/");
    expect(trustedAppOrigin()).toBe("https://snitch.example");
  });
  it.each(["", "not-a-url", "javascript:alert(1)", "http://attacker.invalid", "https://user:pass@example.com"])(
    "rejects unsafe configuration %s rather than falling back to the caller", (value) => {
      vi.stubEnv("SNITCH_APP_URL", value);
      expect(() => trustedAppOrigin()).toThrow();
    },
  );
});