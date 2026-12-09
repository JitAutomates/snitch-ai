import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/_authenticated/onboarding";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => options,
  useNavigate: () => vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/api", () => ({ authFetch: vi.fn() }));

afterEach(cleanup);

describe("onboarding region", () => {
  it("defaults to Hong Kong and preserves another region when returning to the question", () => {
    const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
    render(<Page />);
    fireEvent.change(screen.getByLabelText("Industry"), { target: { value: "Software" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Main product or service"), { target: { value: "Analytics" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("combobox")).toHaveTextContent("Hong Kong");
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "Singapore" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("combobox")).toHaveTextContent("Singapore");
  });
});