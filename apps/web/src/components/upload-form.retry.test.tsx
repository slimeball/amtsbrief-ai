import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { router } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { UploadForm } from "./upload-form";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock").then((m) => m.navigationMock));

const pdf = () => new File(["%PDF-1.7"], "letter.pdf", { type: "application/pdf" });

async function uploadOnce() {
  await userEvent.upload(screen.getByLabelText(/choose a file or drag it here/i), pdf());
  await userEvent.click(screen.getByRole("button", { name: /upload and analyse/i }));
}

afterEach(() => {
  vi.restoreAllMocks();
  router.push.mockClear();
});

describe("UploadForm retry on transient errors", () => {
  it("shows the SERVICE_UNAVAILABLE message with a retry that resends the same file", async () => {
    const upload = vi
      .spyOn(api, "uploadLetter")
      .mockRejectedValueOnce(new ApiRequestError(503, "SERVICE_UNAVAILABLE", "down"))
      .mockResolvedValue({ id: "L2" } as Awaited<ReturnType<typeof api.uploadLetter>>);
    renderWithProviders(<UploadForm />);
    await uploadOnce();
    expect(await screen.findByRole("alert")).toHaveTextContent("Service temporarily unavailable");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/letters/L2"));
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1]?.[0].name).toBe("letter.pdf");
  });

  it("offers retry after a network error", async () => {
    vi.spyOn(api, "uploadLetter").mockRejectedValue(new ApiRequestError(0, "NETWORK_ERROR", "x"));
    renderWithProviders(<UploadForm />);
    await uploadOnce();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("does not offer retry for errors the same file cannot fix (415)", async () => {
    vi.spyOn(api, "uploadLetter").mockRejectedValue(
      new ApiRequestError(415, "UNSUPPORTED_TYPE", "x"),
    );
    renderWithProviders(<UploadForm />);
    await uploadOnce();
    expect(await screen.findByRole("alert")).toHaveTextContent("not supported");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});
