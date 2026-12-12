import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { navigationMock, router } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { RequireAuth } from "./require-auth";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock").then((m) => m.navigationMock));

const user = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "a@example.test",
  uiLocale: "en" as const,
  createdAt: "2026-12-01T09:00:00.000Z",
};

beforeEach(() => void navigationMock);
afterEach(() => {
  vi.restoreAllMocks();
  router.replace.mockClear();
});

describe("RequireAuth", () => {
  it("shows a loading status while the session is being checked", () => {
    vi.spyOn(api, "me").mockReturnValue(new Promise(() => undefined));
    renderWithProviders(<RequireAuth>secret</RequireAuth>);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
  });

  it("renders children for a signed-in user", async () => {
    vi.spyOn(api, "me").mockResolvedValue(user);
    renderWithProviders(<RequireAuth>secret</RequireAuth>);
    expect(await screen.findByText("secret")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("redirects to /login on 401", async () => {
    vi.spyOn(api, "me").mockRejectedValue(new ApiRequestError(401, "UNAUTHENTICATED", "x"));
    renderWithProviders(<RequireAuth>secret</RequireAuth>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
  });

  it("shows an error with retry on 5xx or network failure, without redirecting", async () => {
    const me = vi
      .spyOn(api, "me")
      .mockRejectedValueOnce(new ApiRequestError(503, "INTERNAL_ERROR", "down"))
      .mockResolvedValue(user);
    renderWithProviders(<RequireAuth>secret</RequireAuth>);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "could not check your sign-in status",
    );
    expect(router.replace).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("secret")).toBeInTheDocument();
    expect(me).toHaveBeenCalledTimes(2);
  });
});
