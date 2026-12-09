// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), update: vi.fn(), insert: vi.fn(), lookup: vi.fn(), mail: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock("@/server/password-reset", () => ({
  normalizeEmail: (s: string) => s.toLowerCase(), hashSecret: (s: string) => `hash:${s}`,
  generateResetToken: () => "test-only-reset-token", generateLetterCode: () => "ABCDEF",
  findAuthUserIdByEmail: mocks.lookup, sendResetCodeEmail: mocks.mail,
  RESET_TOKEN_TTL_MS: 900000, CODE_TTL_MS: 900000, RESEND_COOLDOWN_MS: 90000,
}));
import { Route as VerifyRoute } from "@/routes/api/auth/forgot/verify";
import { Route as RequestRoute } from "@/routes/api/auth/forgot/request";
type Handler = { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } };
const verify = (VerifyRoute as unknown as Handler).server.handlers.POST;
const requestCode = (RequestRoute as unknown as Handler).server.handlers.POST;
const row = { id: 1, code_hash: "hash:ABCDEF", expires_at: new Date(Date.now() + 900000).toISOString(), attempt_count: 100, verified_at: null, consumed_at: null };
let latest: { last_sent_at: string } | null;
const chain = {
  select: () => chain, eq: () => chain, is: () => chain, order: () => chain,
  limit: () => ({ then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [row], error: null }).then(resolve), maybeSingle: async () => ({ data: latest, error: null }) }),
  update: mocks.update, insert: mocks.insert,
};
function submit(handler: Handler["server"]["handlers"]["POST"], body: unknown) {
  return handler({ request: new Request("https://snitch.example/api/auth/forgot", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }) });
}
beforeEach(() => {
  vi.clearAllMocks(); latest = null;
  mocks.from.mockReturnValue(chain);
  mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.lookup.mockResolvedValue("test-user"); mocks.mail.mockResolvedValue(undefined);
});
describe("password recovery ownership", () => {
  it("wrong guesses never write to the owner's challenge", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await submit(verify, { email: "owner@example.com", code: "ZZZZZZ" })).status).toBe(400);
    }
    expect(mocks.update).not.toHaveBeenCalled();
    expect((await submit(verify, { email: "owner@example.com", code: "ABCDEF" })).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledOnce();
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ reset_token_hash: "hash:test-only-reset-token" }));
  });
  it("sends recovery proof only to the account mailbox, never the requester", async () => {
    const response = await submit(requestCode, { email: "owner@example.com" });
    expect(response.status).toBe(200);
    expect(mocks.mail).toHaveBeenCalledWith("owner@example.com", "ABCDEF");
    const body = await response.text();
    expect(body).not.toContain("ABCDEF");
    expect(body).not.toContain("resetToken");
  });
  it("unknown accounts and cooldowns give the same response without mail", async () => {
    mocks.lookup.mockResolvedValueOnce(null);
    const unknown = await submit(requestCode, { email: "unknown@example.com" });
    latest = { last_sent_at: new Date().toISOString() };
    const cooldown = await submit(requestCode, { email: "owner@example.com" });
    expect(await unknown.json()).toEqual(await cooldown.json());
    expect(mocks.mail).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});