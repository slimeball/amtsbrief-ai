import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { api } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { router } from "@/test/navigation-mock";
import { AXE_OPTIONS, renderWithProviders } from "@/test/render";
import { DeleteLetter } from "./delete-letter";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock").then((m) => m.navigationMock));

afterEach(() => {
  vi.restoreAllMocks();
  router.replace.mockClear();
});

describe("DeleteLetter (F9)", () => {
  it("opens a labelled alertdialog, and Cancel closes it and returns focus to the trigger", async () => {
    renderWithProviders(<DeleteLetter letterId="L1" />);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: "Delete letter" });
    await userEvent.click(trigger);
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveAccessibleName("Delete letter");
    expect(dialog).toHaveAccessibleDescription(/cannot be undone/i);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("deletes via the API and returns to the list", async () => {
    const del = vi.spyOn(api, "deleteLetter").mockResolvedValue(undefined);
    renderWithProviders(<DeleteLetter letterId="L1" />);
    await userEvent.click(screen.getByRole("button", { name: "Delete letter" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/letters"));
    expect(del.mock.calls[0]?.[0]).toBe("L1");
  });

  it("keeps the dialog open and shows the error when deletion fails", async () => {
    vi.spyOn(api, "deleteLetter").mockRejectedValue(
      new ApiRequestError(500, "INTERNAL_ERROR", "x"),
    );
    renderWithProviders(<DeleteLetter letterId="L1" />);
    await userEvent.click(screen.getByRole("button", { name: "Delete letter" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("server had a problem");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("has no axe violations while open", async () => {
    const { container } = renderWithProviders(<DeleteLetter letterId="L1" />);
    await userEvent.click(screen.getByRole("button", { name: "Delete letter" }));
    expect(await axe(container, AXE_OPTIONS)).toHaveNoViolations();
  });
});
