import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AXE_OPTIONS, renderWithProviders } from "@/test/render";
import { UploadForm } from "./upload-form";

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

describe("UploadForm (F2)", () => {
  it("exposes a labelled, keyboard-reachable file input", async () => {
    renderWithProviders(<UploadForm />);
    const input = screen.getByLabelText(/choose a file or drag it here/i);
    expect(input).toHaveAttribute("type", "file");
    await userEvent.tab();
    expect(input).toHaveFocus();
    expect(screen.getByRole("button", { name: /upload and analyse/i })).toBeDisabled();
  });

  it("rejects an oversized file with an alert and keeps submit disabled", async () => {
    renderWithProviders(<UploadForm />);
    const input = screen.getByLabelText(/choose a file or drag it here/i);
    const big = new File(["x"], "big.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("larger than 10 MB");
    expect(screen.getByRole("button", { name: /upload and analyse/i })).toBeDisabled();
  });

  it("enables submit for a valid file and announces the selection", async () => {
    renderWithProviders(<UploadForm />);
    await userEvent.upload(
      screen.getByLabelText(/choose a file or drag it here/i),
      new File(["%PDF-1.7"], "letter.pdf", { type: "application/pdf" }),
    );
    expect(screen.getByText(/selected file: letter\.pdf/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /upload and analyse/i })).toBeEnabled();
  });

  it("defaults the explanation language to the UI language", () => {
    renderWithProviders(<UploadForm />, { locale: "de" });
    expect(screen.getByLabelText("Brief erklären auf")).toHaveValue("de_simple");
  });

  it("has no axe violations", async () => {
    const { container } = renderWithProviders(<UploadForm />);
    expect(await axe(container, AXE_OPTIONS)).toHaveNoViolations();
  });
});
