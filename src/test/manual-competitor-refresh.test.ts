// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ activity: vi.fn(), getUser: vi.fn(), plan: vi.fn(), from: vi.fn(), eq: vi.fn(), single: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: mocks.getUser } }) }));
vi.mock("@/server/require-user", () => ({ getPlan: mocks.plan }));
vi.mock("@/server/activity/fetch-competitor-activity", () => ({ fetchCompetitorActivity: mocks.activity }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { Route } from "@/routes/api/activity/refresh";
const post = (Route as unknown as { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } }).server.handlers.POST;
const uid = "11111111-1111-4111-8111-111111111111", cid = "22222222-2222-4222-8222-222222222222";
const call = (reason = "manual") => post({ request: new Request("http://localhost/api/activity/refresh", { method: "POST", headers: { Authorization: "Bearer test-fixture" }, body: JSON.stringify({ reason, competitorId: cid }) }) });
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("SUPABASE_URL", "https://test.invalid"); vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture");
  mocks.getUser.mockResolvedValue({ data: { user: { id: uid } } }); mocks.plan.mockResolvedValue("premium");
  const chain = { select: () => chain, eq: mocks.eq, maybeSingle: mocks.single };
  mocks.from.mockReturnValue(chain); mocks.eq.mockReturnValue(chain); mocks.single.mockResolvedValue({ data: { id: cid }, error: null });
  mocks.activity.mockResolvedValue({ updated: 1, skipped: 0, failures: [], throttled: false });
});
describe("selected manual competitor refresh", () => {
  it("requires Premium on the server", async () => {
    mocks.plan.mockResolvedValue("free"); expect((await call()).status).toBe(403); expect(mocks.activity).not.toHaveBeenCalled();
  });
  it("rejects another owner's or automatic competitor", async () => {
    mocks.single.mockResolvedValue({ data: null, error: null }); expect((await call()).status).toBe(404);
    expect(mocks.eq).toHaveBeenCalledWith("user_id", uid); expect(mocks.eq).toHaveBeenCalledWith("source", "manual"); expect(mocks.eq).toHaveBeenCalledWith("id", cid); expect(mocks.activity).not.toHaveBeenCalled();
  });
  it("passes the verified user and selected peer with the existing ten-minute cooldown", async () => {
    expect((await call()).status).toBe(200); expect(mocks.activity).toHaveBeenCalledWith(uid, { minIntervalMs: 600000, competitorId: cid });
  });
  it("honors throttled runs", async () => {
    mocks.activity.mockResolvedValue({ throttled: true }); expect((await call()).status).toBe(429);
  });
  it("disallows selecting a competitor for cron or onboarding", async () => {
    expect((await call("weekly")).status).toBe(400); expect((await call("onboarding")).status).toBe(400); expect(mocks.activity).not.toHaveBeenCalled();
  });
});
