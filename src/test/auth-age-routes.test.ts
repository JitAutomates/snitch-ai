// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signup: vi.fn(), getUser: vi.fn(), from: vi.fn(), update: vi.fn(),
  deleteUser: vi.fn(), updateUser: vi.fn(), grantTrial: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { signUp: mocks.signup, getUser: mocks.getUser } }),
}));
vi.mock("@/server/password-policy", () => ({
  isPasswordLeaked: async () => false,
  LEAKED_PASSWORD_MESSAGE: "Choose a different password.",
}));
vi.mock("@/server/trial", () => ({ grantCardFreeTrial: mocks.grantTrial }));
vi.mock("@/server/auth-rate-limit", () => ({
  clientIp: () => "test", hashIp: () => "test-hash", countRecent: async () => 0,
  recordEvent: async () => undefined, SIGNUP_LIMIT: 10,
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: mocks.from,
    auth: { admin: { deleteUser: mocks.deleteUser, updateUserById: mocks.updateUser } },
  },
}));
import { Route as SignupRoute } from "@/routes/api/auth/signup";
import { Route as ConfirmRoute } from "@/routes/api/auth/confirm-age";
type HandlerRoute = { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } };
const signup = (SignupRoute as unknown as HandlerRoute).server.handlers.POST;
const confirm = (ConfirmRoute as unknown as HandlerRoute).server.handlers.POST;
const userId = "11111111-1111-4111-8111-111111111111";

function submit(handler: HandlerRoute["server"]["handlers"]["POST"], birth: string, isSignup: boolean) {
  return handler({ request: new Request("http://localhost/api/auth/test", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer test-token" },
    body: JSON.stringify({ birth_date: birth, agree: true, ...(isSignup ? { email: "age-test@example.invalid", password: "test-only-password-927" } : {}) }),
  }) });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-03T01:20:00Z"));
  vi.stubEnv("SUPABASE_URL", "https://test.invalid");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
  mocks.signup.mockResolvedValue({ data: { user: { id: userId }, session: null }, error: null });
  mocks.getUser.mockResolvedValue({ data: { user: { id: userId, user_metadata: {} } }, error: null });
  mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
  mocks.from.mockReturnValue({
    upsert: async () => ({ error: null }),
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: userId }, error: null }) }) }),
    update: mocks.update,
    delete: () => ({ eq: async () => ({ error: null }) }),
  });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.grantTrial.mockResolvedValue({ granted: true, endsAt: null });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("server minimum age", () => {
  it("signup never uses an untrusted request host for email confirmation", async () => {
    vi.stubEnv("SNITCH_APP_URL", undefined);
    const response = await signup({ request: new Request("https://attacker.invalid/api/auth/signup", {
      method: "POST", headers: { "Content-Type": "application/json", Host: "attacker.invalid" },
      body: JSON.stringify({ email: "age-test@example.invalid", password: "test-only-password-927", birth_date: "2013-12-03", agree: true }),
    }) });
    expect(response.status).toBe(200);
    expect(mocks.signup).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ emailRedirectTo: "https://snitchv1.lovable.app" }),
    }));
  });
  it("sign-up accepts the 13th birthday and reaches authentication", async () => {
    expect((await submit(signup, "2013-12-03", true)).status).toBe(200);
    expect(mocks.signup).toHaveBeenCalledOnce();
  });
  it("sign-up rejects under-13 users before creating an account", async () => {
    expect((await submit(signup, "2013-12-04", true)).status).toBe(400);
    expect(mocks.signup).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("age confirmation accepts the 13th birthday and saves verification", async () => {
    expect((await submit(confirm, "2013-12-03", false)).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ is_adult: true, age_verified: true }));
    expect(mocks.updateUser).toHaveBeenCalledWith(userId, {
      user_metadata: { is_adult: true, age_verified: true },
    });
    expect(mocks.grantTrial).toHaveBeenCalledOnce();
    expect(mocks.updateUser.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.grantTrial.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });
  it("age confirmation still rejects under-13 users", async () => {
    expect((await submit(confirm, "2013-12-04", false)).status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.deleteUser).toHaveBeenCalledWith(userId);
    expect(mocks.grantTrial).not.toHaveBeenCalled();
  });
});