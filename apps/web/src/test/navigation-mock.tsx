import { createElement, type AnchorHTMLAttributes } from "react";
import { vi } from "vitest";

/** Shared stand-in for @/i18n/navigation (the real one needs the Next.js app router). */
export const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() };

export const navigationMock = {
  useRouter: () => router,
  usePathname: () => "/",
  Link: ({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    createElement("a", { href, ...props }),
};
