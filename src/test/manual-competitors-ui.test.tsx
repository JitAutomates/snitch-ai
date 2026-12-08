import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
const mocks = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api", () => ({ authFetch: mocks.api }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ to, search, children }: { to: string; search: { id: string }; children: ReactNode }) => <a href={`${to}?id=${search.id}`}>{children}</a> }));
import { ManualCompetitors } from "@/components/manual-competitors";
const id = "11111111-1111-4111-8111-111111111111";
let rows: { id: string; name: string; company_url: string }[];
function mount(premium = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><ManualCompetitors premium={premium} onChanged={vi.fn()} /></QueryClientProvider>);
}
beforeEach(() => {
  rows = []; vi.clearAllMocks();
  mocks.api.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === "/api/activity/refresh") return { ok: true, failures: [] };
    if (options?.method === "POST") { rows.push({ id, ...JSON.parse(String(options.body)) }); return { ok: true }; }
    if (options?.method === "DELETE") { rows = rows.filter(row => row.id !== JSON.parse(String(options.body)).id); return { ok: true }; }
    return { competitors: [...rows] };
  });
});
afterEach(cleanup);
describe("extra competitor controls", () => {
  it("lets Free users add and remove without running research or accessing Premium details", async () => {
    mount(); await screen.findByText("Add up to 3 companies you care about that auto-detect missed.");
    fireEvent.change(screen.getByLabelText("Company name"), { target: { value: "Acme" } });
    fireEvent.change(screen.getByLabelText("Company website"), { target: { value: "https://acme.com" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add$/ }));
    await screen.findByText("Acme", { exact: true });
    expect(screen.queryByRole("link", { name: "Acme" })).toBeNull();
    expect(mocks.api.mock.calls.some(([path]) => path === "/api/activity/refresh")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Remove Acme" }));
    await screen.findByText("Add up to 3 companies you care about that auto-detect missed.");
  });
  it("disables Add after three saved rows", async () => {
    rows = Array.from({ length: 3 }, (_, i) => ({ id: `11111111-1111-4111-8111-11111111111${i}`, name: `Peer ${i}`, company_url: `https://peer${i}.com` }));
    mount(); await screen.findByText("Peer 2");
    expect(screen.getByRole("button", { name: /^Add$/ })).toBeDisabled();
  });
  it("shows invalid URL feedback without sending a mutation", async () => {
    mount(); await screen.findByText("Add up to 3 companies you care about that auto-detect missed.");
    fireEvent.change(screen.getByLabelText("Company name"), { target: { value: "Acme" } });
    fireEvent.change(screen.getByLabelText("Company website"), { target: { value: "https://linkedin.com" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add$/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("public HTTPS");
    expect(mocks.api.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });
  it("links Premium to the selected peer and refreshes only its saved ID", async () => {
    rows = [{ id, name: "Acme", company_url: "https://acme.com" }]; mount(true);
    expect(await screen.findByRole("link", { name: /^Acme$/ })).toHaveAttribute("href", `/competitor-monitor?id=${id}`);
    fireEvent.click(screen.getByRole("button", { name: "Refresh Acme" }));
    await waitFor(() => expect(mocks.api).toHaveBeenCalledWith("/api/activity/refresh", { method: "POST", body: JSON.stringify({ reason: "manual", competitorId: id }) }));
  });
});
