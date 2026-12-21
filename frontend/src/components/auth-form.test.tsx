import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthForm } from "./auth-form";

const { apiMock } = vi.hoisted(() => ({ apiMock: vi.fn() }));

vi.mock("@/lib/api", () => ({
  api: apiMock,
  errorMessage: (error: Error) => error.message,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function renderForm(mode: "login" | "register") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthForm mode={mode} />
    </QueryClientProvider>,
  );
}

describe("authentication form", () => {
  afterEach(() => cleanup());
  beforeEach(() => apiMock.mockReset());

  it("shows registration validation errors without sending invalid data", async () => {
    renderForm("register");
    fireEvent.input(screen.getByLabelText("Your name"), {
      target: { value: "A" },
    });
    fireEvent.input(screen.getByLabelText("Organization"), {
      target: { value: "X" },
    });
    fireEvent.input(screen.getByLabelText("Work email"), {
      target: { value: "not-an-email" },
    });
    fireEvent.input(screen.getByLabelText("Password"), {
      target: { value: "short" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Create workspace" }).closest("form")!,
    );

    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Enter an organization name.")).toBeInTheDocument();
    expect(screen.getByText("Use at least 12 characters.")).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalled();
  });

  it("shows an accessible server error after a failed sign-in", async () => {
    apiMock.mockRejectedValueOnce(new Error("Invalid email or password."));
    renderForm("login");
    fireEvent.input(screen.getByLabelText("Work email"), {
      target: { value: "person@example.test" },
    });
    fireEvent.input(screen.getByLabelText("Password"), {
      target: { value: "correct-horse-battery" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Sign in" }).closest("form")!,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password.",
    );
    await waitFor(() => expect(apiMock).toHaveBeenCalledOnce());
  });
});
