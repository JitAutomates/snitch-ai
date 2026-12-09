// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), from: vi.fn(), session: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/server/stripe", async () => ({
  ...(await vi.importActual<typeof import("@/server/stripe")>("@/server/stripe")),
  bearerUserId: mocks.user,
  getStripe: () => ({ billingPortal: { sessions: { create: mocks.session } } }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { Route } from "@/routes/api/stripe/portal";
const post = (Route as unknown as { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } }).server.handlers.POST;
function openPortal() {
  return post({ request: new Request("https://attacker.invalid/api/stripe/portal", {
    method: "POST", headers: { Host: "attacker.invalid", "X-Forwarded-Host": "attacker.invalid" },
  }) });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SNITCH_APP_URL", undefined);
  mocks.user.mockResolvedValue("test-user");
  mocks.from.mockReturnValue({ select: () => ({ eq: () => ({ single: async () => ({ data: { stripe_customer_id: "cus_test" }, error: null }) }) }) });
  mocks.session.mockResolvedValue({ url: "https://billing.stripe.com/test" });
});
afterEach(() => vi.unstubAllEnvs());
describe("billing portal return security", () => {
  it("uses the trusted destination even with a malicious request host", async () => {
    expect((await openPortal()).status).toBe(200);
    expect(mocks.session).toHaveBeenCalledWith({ customer: "cus_test", return_url: "https://snitchv1.lovable.app/billing" });
  });
  it("still rejects unsigned callers before any account or provider work", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await openPortal()).status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.session).not.toHaveBeenCalled();
  });
});