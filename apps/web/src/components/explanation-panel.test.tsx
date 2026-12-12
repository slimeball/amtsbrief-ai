import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { api } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { SAMPLE_EXPLANATIONS } from "@/mocks/fixtures";
import { AXE_OPTIONS, renderWithProviders } from "@/test/render";
import { ExplanationPanel } from "./explanation-panel";

afterEach(() => vi.restoreAllMocks());

describe("ExplanationPanel", () => {
  it("renders a ready explanation in the selected language with a matching lang attribute", async () => {
    vi.spyOn(api, "getExplanation").mockResolvedValue({
      state: "ready",
      explanation: SAMPLE_EXPLANATIONS.zh,
    });
    const { container } = renderWithProviders(
      <ExplanationPanel letterId="id" lang="zh" onLangChange={vi.fn()} />,
    );
    const body = await screen.findByTestId("explanation-body");
    expect(body).toHaveAttribute("lang", "zh");
    expect(body).toHaveTextContent("税务局");
    expect(screen.getByTestId("explanation-lang-zh")).toHaveAttribute("aria-pressed", "true");
    expect(await axe(container, AXE_OPTIONS)).toHaveNoViolations();
  });

  it("announces a short status instead of making the explanation body a live region", async () => {
    vi.spyOn(api, "getExplanation").mockResolvedValue({
      state: "ready",
      explanation: SAMPLE_EXPLANATIONS.zh,
    });
    renderWithProviders(<ExplanationPanel letterId="id" lang="zh" onLangChange={vi.fn()} />);
    const body = await screen.findByTestId("explanation-body");
    expect(body.closest("[aria-live]")).toBeNull();
    expect(body.closest("[aria-busy]")).not.toBeNull();
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Explanation in 中文 (Chinese) loaded.");
    expect(status).not.toHaveTextContent("税务局");
  });

  it("shows a polite generating state for 202 GENERATING", async () => {
    vi.spyOn(api, "getExplanation").mockResolvedValue({ state: "generating" });
    renderWithProviders(<ExplanationPanel letterId="id" lang="en" onLangChange={vi.fn()} />);
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Generating the explanation…");
    const visible = screen.getByText("Generating the explanation…", {
      selector: "p:not(.sr-only)",
    });
    expect(visible.closest("[aria-busy]")).toHaveAttribute("aria-busy", "true");
    expect(visible.closest("[aria-live]")).toBeNull();
    expect(screen.queryByTestId("explanation-body")).not.toBeInTheDocument();
  });

  it("shows LETTER_NOT_READY (409) without a pointless retry button", async () => {
    vi.spyOn(api, "getExplanation").mockRejectedValue(
      new ApiRequestError(409, "LETTER_NOT_READY", "x"),
    );
    renderWithProviders(<ExplanationPanel letterId="id" lang="en" onLangChange={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be processed");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("offers retry for transient errors and reports language switches", async () => {
    vi.spyOn(api, "getExplanation").mockRejectedValue(
      new ApiRequestError(500, "INTERNAL_ERROR", "x"),
    );
    const onLangChange = vi.fn();
    renderWithProviders(<ExplanationPanel letterId="id" lang="en" onLangChange={onLangChange} />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("explanation-lang-de_simple"));
    expect(onLangChange).toHaveBeenCalledWith("de_simple");
  });
});
