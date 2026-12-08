// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ requireUser: vi.fn(), rpc: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(), remove: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/server/require-user", () => ({ requireUser: mocks.requireUser }));
import { Route } from "@/routes/api/competitors/manual";
const handlers = (Route as unknown as { server: { handlers: Record<string, (input: { request: Request }) => Promise<Response>> } }).server.handlers;
const uid = "11111111-1111-4111-8111-111111111111";
const cid = "22222222-2222-4222-8222-222222222222";
const chain = { select: mocks.select, eq: mocks.eq, order: mocks.order, limit: mocks.limit, delete: mocks.remove };
function call(method: string, body?: unknown) {
  return handlers[method]!({ request: new Request("http://localhost/api/competitors/manual", { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }) });
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireUser.mockResolvedValue({ user: { id: uid }, db: { from: mocks.from, rpc: mocks.rpc } });
  mocks.from.mockReturnValue(chain); mocks.select.mockReturnValue(chain); mocks.eq.mockReturnValue(chain); mocks.order.mockReturnValue(chain); mocks.remove.mockReturnValue(chain);
  mocks.limit.mockResolvedValue({ data: [], error: null });
  mocks.rpc.mockResolvedValue({ data: { id: cid }, error: null });
});
describe("manual competitor API", () => {
  it.each(["GET", "POST", "DELETE"])("requires verified auth for %s", async (method) => {
    mocks.requireUser.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    expect((await call(method)).status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("lists only the owner's three manual rows", async () => {
    expect((await call("GET")).status).toBe(200);
    expect(mocks.eq).toHaveBeenCalledWith("user_id", uid); expect(mocks.eq).toHaveBeenCalledWith("source", "manual"); expect(mocks.limit).toHaveBeenCalledWith(3);
  });
  it("allows adding on either plan using only the verified owner", async () => {
    expect((await call("POST", { name: " Acme ", company_url: "https://acme.com" })).status).toBe(201);
    expect(mocks.rpc).toHaveBeenCalledWith("add_manual_competitor", { p_user_id: uid, p_name: "Acme", p_company_url: "https://acme.com/" });
  });
  it("reports the database-enforced limit without inserting again", async () => {
    mocks.rpc.mockResolvedValue({ error: { message: "manual_competitor_limit" } });
    const response = await call("POST", { name: "Acme", company_url: "https://acme.com" });
    expect(response.status).toBe(400); expect((await response.json()).error).toContain("up to 3"); expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it("rejects blocked websites before saving", async () => {
    expect((await call("POST", { name: "Acme", company_url: "https://linkedin.com" })).status).toBe(400); expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("rejects forged ownership", async () => {
    expect((await call("POST", { name: "Acme", company_url: "https://acme.com", user_id: cid })).status).toBe(400); expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("removal cannot target automatic peers or another owner's rows", async () => {
    mocks.select.mockResolvedValue({ data: [], error: null });
    expect((await call("DELETE", { id: cid })).status).toBe(404);
    expect(mocks.eq).toHaveBeenCalledWith("user_id", uid); expect(mocks.eq).toHaveBeenCalledWith("source", "manual"); expect(mocks.eq).toHaveBeenCalledWith("id", cid);
  });
  it("removes an owned manual row", async () => {
    mocks.select.mockResolvedValue({ data: [{ id: cid }], error: null });
    expect((await call("DELETE", { id: cid })).status).toBe(200);
  });
});
