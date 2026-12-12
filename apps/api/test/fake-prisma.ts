import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";

type Row = Record<string, unknown> & { id: string };

/**
 * Minimal in-memory stand-in for the Prisma calls the API makes, so HTTP tests run without Postgres.
 * Only the query shapes used by the services are supported.
 */
export class FakePrisma {
  users: Row[] = [];

  user = {
    create: ({ data }: { data: Record<string, unknown> }) => {
      if (this.users.some((u) => u.email === data.email)) {
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });
      }
      const row: Row = { id: randomUUID(), uiLocale: "en", createdAt: new Date(), ...data };
      this.users.push(row);
      return Promise.resolve(row);
    },
    findUnique: ({ where }: { where: { id?: string; email?: string } }) =>
      Promise.resolve(this.users.find((u) => (where.id ? u.id === where.id : u.email === where.email)) ?? null),
  };

  $queryRaw = () => Promise.resolve([{ ok: 1 }]);
  $connect = () => Promise.resolve();
  $disconnect = () => Promise.resolve();
}
