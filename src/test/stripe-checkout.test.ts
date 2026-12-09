// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  bearerUserId: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(),
  single: vi.fn(), update: vi.fn(), createCustomer: vi.fn(), createSession: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/server/stripe", () => ({
  bearerUserId: mocks.bearerUserId,
  appOrigin: () => "https://snitchv1.lovable.app",
  getStripe: () => ({
    customers: { create: mocks.createCustomer },
    checkout: { sessions: { create: mocks.createSession } },
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { Route } from "@/routes/api/stripe/checkout";

const post = (Route as unknown as { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } }).server.handlers.POST;
const uid = "11111111-1111-4111-8111-111111111111";
const chain = { select: mocks.select, eq: mocks.eq, single: mocks.single, update: mocks.update };
function checkout(body: unknown = { interval: "monthly" }) {
  return post({ request: new Request("https://snitchv1.lovable.app/api/stripe/checkout", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }) });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("STRIPE_PRICE_MONTHLY", "price_monthly_test");
  vi.stubEnv("STRIPE_PRICE_YEARLY", "price_yearly_test");
  mocks.bearerUserId.mockResolvedValue(uid);
  mocks.from.mockReturnValue(chain);
  mocks.select.mockReturnValue(chain);
  mocks.eq.mockReturnValue(chain);
  mocks.single.mockResolvedValue({ data: { id: uid, stripe_customer_id: null }, error: null });
  mocks.update.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
  mocks.createCustomer.mockResolvedValue({ id: "cus_test" });
  mocks.createSession.mockResolvedValue({ url: "https://checkout.stripe.com/test" });
});

describe("Stripe checkout", () => {
  it("requires a verified user before contacting Stripe or reading profiles", async () => {
    mocks.bearerUserId.mockResolvedValue(null);
    expect((await checkout()).status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.createCustomer).not.toHaveBeenCalled();
  });
  it.each(["monthly", "yearly"])("saves a trusted customer before opening %s checkout", async (interval) => {
    const response = await checkout({ interval });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.com/test", interval });
    expect(mocks.update).toHaveBeenCalledWith({ stripe_customer_id: "cus_test" });
    expect(mocks.createCustomer).toHaveBeenCalledWith({ metadata: { supabase_user_id: uid } });
    expect(mocks.createSession).toHaveBeenCalledWith(expect.objectContaining({
      customer: "cus_test", client_reference_id: uid,
      line_items: [{ price: `price_${interval}_test`, quantity: 1 }],
    }));
  });
  it("reuses an existing saved customer without rewriting the profile", async () => {
    mocks.single.mockResolvedValue({ data: { id: uid, stripe_customer_id: "cus_existing" }, error: null });
    expect((await checkout()).status).toBe(200);
    expect(mocks.createCustomer).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.createSession).toHaveBeenCalledWith(expect.objectContaining({ customer: "cus_existing" }));
  });
  it("stops checkout and logs the internal cause when customer saving fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.update.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: { code: "0A000", message: "trigger functions can only be called as triggers" } }) });
    const response = await checkout();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save Stripe customer" });
    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("[stripe/checkout] customer save failed", expect.objectContaining({ code: "0A000" }));
    log.mockRestore();
  });
});