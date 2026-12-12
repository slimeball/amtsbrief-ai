import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

/** Equality-only matcher for the simple where clauses the services use (cursor clauses are ignored). */
const matches = (row: Row, where: Where = {}): boolean =>
  Object.entries(where).every(([k, v]) => {
    if (k === "AND" || k === "OR") return true;
    if (v && typeof v === "object" && !(v instanceof Date)) {
      const op = v as { lt?: Date };
      return op.lt ? (row[k] as Date) < op.lt : true;
    }
    return row[k] === v;
  });

/**
 * In-memory stand-in for the Prisma calls the API makes, so HTTP and service tests run without
 * Postgres. Supports only the query shapes used by the services; cascades like the real schema.
 */
export class FakePrisma {
  users: Row[] = [];
  letters: Row[] = [];
  analyses: Row[] = [];
  explanations: Row[] = [];

  user = {
    create: ({ data }: { data: Where }) => {
      if (this.users.some((u) => u.email === data.email)) {
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "test",
        });
      }
      const row: Row = { id: randomUUID(), uiLocale: "en", createdAt: new Date(), ...data };
      this.users.push(row);
      return Promise.resolve(row);
    },
    findUnique: ({ where }: { where: { id?: string; email?: string } }) =>
      Promise.resolve(
        this.users.find((u) => (where.id ? u.id === where.id : u.email === where.email)) ?? null,
      ),
  };

  letter = {
    create: ({ data }: { data: Where }) => {
      const now = new Date();
      const row: Row = {
        id: randomUUID(),
        status: "UPLOADED",
        failureReason: null,
        pageCount: null,
        ocrText: null,
        ocrConfidence: null,
        senderName: null,
        category: null,
        urgency: null,
        nextDeadline: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      this.letters.push(row);
      return Promise.resolve(row);
    },
    findUnique: ({ where, include }: { where: { id: string }; include?: { analysis?: boolean } }) =>
      Promise.resolve(
        this.withIncludes(
          this.letters.find((l) => l.id === where.id),
          include,
        ),
      ),
    findFirst: ({ where, include }: { where: Where; include?: { analysis?: boolean } }) =>
      Promise.resolve(
        this.withIncludes(
          this.letters.find((l) => matches(l, where)),
          include,
        ),
      ),
    findMany: ({ where, take }: { where: Where; take?: number }) =>
      Promise.resolve(this.letters.filter((l) => matches(l, where)).slice(0, take)),
    count: ({ where }: { where: Where }) =>
      Promise.resolve(this.letters.filter((l) => matches(l, where)).length),
    update: ({ where, data }: { where: { id: string }; data: Where }) => {
      const row = this.letters.find((l) => l.id === where.id);
      if (!row)
        throw new Prisma.PrismaClientKnownRequestError("Not found", {
          code: "P2025",
          clientVersion: "test",
        });
      Object.assign(row, data, { updatedAt: new Date() });
      return Promise.resolve(row);
    },
    updateMany: ({ where, data }: { where: Where; data: Where }) => {
      const rows = this.letters.filter((l) => matches(l, where));
      rows.forEach((r) => Object.assign(r, data, { updatedAt: new Date() }));
      return Promise.resolve({ count: rows.length });
    },
    deleteMany: ({ where }: { where: Where }) => {
      const gone = this.letters.filter((l) => matches(l, where)).map((l) => l.id);
      this.letters = this.letters.filter((l) => !gone.includes(l.id));
      this.analyses = this.analyses.filter((a) => !gone.includes(a.letterId as string));
      this.explanations = this.explanations.filter((e) => !gone.includes(e.letterId as string));
      return Promise.resolve({ count: gone.length });
    },
  };

  analysis = {
    upsert: ({
      where,
      create,
      update,
    }: {
      where: { letterId: string };
      create: Where;
      update: Where;
    }) => {
      const existing = this.analyses.find((a) => a.letterId === where.letterId);
      if (existing) return Promise.resolve(Object.assign(existing, update));
      const row: Row = { id: randomUUID(), createdAt: new Date(), ...create };
      this.analyses.push(row);
      return Promise.resolve(row);
    },
  };

  explanation = {
    findUnique: ({
      where,
    }: {
      where: { letterId_language: { letterId: string; language: string } };
    }) => {
      const k = where.letterId_language;
      return Promise.resolve(
        this.explanations.find((e) => e.letterId === k.letterId && e.language === k.language) ??
          null,
      );
    },
    upsert: ({
      where,
      create,
    }: {
      where: { letterId_language: { letterId: string; language: string } };
      create: Where;
    }) => {
      const k = where.letterId_language;
      this.explanations = this.explanations.filter(
        (e) => !(e.letterId === k.letterId && e.language === k.language),
      );
      const row: Row = { id: randomUUID(), createdAt: new Date(), ...create };
      this.explanations.push(row);
      return Promise.resolve(row);
    },
  };

  $transaction = (ops: Promise<unknown>[]) => Promise.all(ops);
  $queryRaw = () => Promise.resolve([{ ok: 1 }]);
  $connect = () => Promise.resolve();
  $disconnect = () => Promise.resolve();

  private withIncludes(row: Row | undefined, include?: { analysis?: boolean }) {
    if (!row) return null;
    return include?.analysis
      ? { ...row, analysis: this.analyses.find((a) => a.letterId === row.id) ?? null }
      : row;
  }
}
