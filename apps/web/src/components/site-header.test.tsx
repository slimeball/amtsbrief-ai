import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { router } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { SiteHeader } from "./site-header";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock").then((m) => m.navigationMock));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const user = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "a@example.test",
  uiLocale: "en" as const,
  createdAt: "2026-12-01T09:00:00.000Z",
};

afterEach(() => {
  vi.restoreAllMocks();
  router.push.mockClear();
});

describe("SiteHeader logout", () => {
  it("does not pretend success: a failed logout shows an alert and keeps the user signed in", async () => {
    vi.spyOn(api, "me").mockResolvedValue(user);
    const logout = vi
      .spyOn(api, "logout")
      .mockRejectedValueOnce(new ApiRequestError(0, "NETWORK_ERROR", "offline"))
      .mockResolvedValue(undefined);
    renderWithProviders(<SiteHeader />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You are still signed in");
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/login"));
    expect(logout).toHaveBeenCalledTimes(2);
  });

  it("treats a 401 on logout as already signed out", async () => {
    vi.spyOn(api, "me").mockResolvedValue(user);
    vi.spyOn(api, "logout").mockRejectedValue(new ApiRequestError(401, "UNAUTHENTICATED", "x"));
    renderWithProviders(<SiteHeader />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/login"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
