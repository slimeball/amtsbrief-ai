import { HttpStatus } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { AppError } from "../common/app-error.js";

/** Keyset cursor for ORDER BY nextDeadline ASC NULLS LAST, createdAt DESC, id DESC. */
export interface ListCursor {
  d: string | null; // nextDeadline (YYYY-MM-DD) of the last item
  c: string; // createdAt ISO
  i: string; // id
}

export const LIST_ORDER: Prisma.LetterOrderByWithRelationInput[] = [
  { nextDeadline: { sort: "asc", nulls: "last" } },
  { createdAt: "desc" },
  { id: "desc" },
];

export function encodeCursor(c: ListCursor): string {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

export function decodeCursor(raw: string): ListCursor {
  try {
    const c = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<ListCursor>;
    if (
      typeof c.c === "string" &&
      typeof c.i === "string" &&
      (c.d === null || typeof c.d === "string")
    ) {
      return { d: c.d, c: c.c, i: c.i };
    }
  } catch {
    /* fall through */
  }
  throw new AppError("VALIDATION_ERROR", HttpStatus.BAD_REQUEST, "Invalid cursor.");
}

/** Rows strictly after the cursor in LIST_ORDER. */
export function afterCursor(c: ListCursor): Prisma.LetterWhereInput {
  const createdAt = new Date(c.c);
  const tieBreak: Prisma.LetterWhereInput = {
    OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: c.i } }],
  };
  if (c.d === null) return { AND: [{ nextDeadline: null }, tieBreak] };
  const d = new Date(`${c.d}T00:00:00Z`);
  return {
    OR: [
      { nextDeadline: { gt: d } },
      { AND: [{ nextDeadline: d }, tieBreak] },
      { nextDeadline: null },
    ],
  };
}
