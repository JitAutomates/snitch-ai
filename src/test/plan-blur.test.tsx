import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => <a href={to} {...props}>{children}</a>,
}));
import { PlanBlur } from "@/components/plan-blur";

beforeEach(() => { vi.useFakeTimers(); navigate.mockClear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Locked section navigation", () => {
  it("waits for feedback before navigating once to Billing", () => {
    render(<PlanBlur locked label="pricing"><div>Prices</div></PlanBlur>);
    const link = screen.getByRole("link", { name: "View plans to unlock pricing" });
    fireEvent.click(link);
    fireEvent.click(link);
    act(() => { vi.advanceTimersByTime(399); });
    expect(navigate).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/billing" });
  });

  it("cancels a pending redirect when the section unmounts", () => {
    const { unmount } = render(<PlanBlur locked label="history"><div>History</div></PlanBlur>);
    fireEvent.click(screen.getByRole("link", { name: "View plans to unlock history" }));
    unmount();
    vi.advanceTimersByTime(400);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("leaves unlocked content interactive without a Billing overlay", () => {
    const action = vi.fn();
    render(<PlanBlur locked={false} label="pricing"><button onClick={action}>Inspect prices</button></PlanBlur>);
    fireEvent.click(screen.getByRole("button", { name: "Inspect prices" }));
    expect(action).toHaveBeenCalledOnce();
    expect(screen.queryByRole("link")).toBeNull();
  });
});