import { Injectable } from "@nestjs/common";
import argon2 from "argon2";

/** argon2id with OWASP-recommended parameters (19 MiB memory, 2 iterations, parallelism 1). */
@Injectable()
export class PasswordHasher {
  private static readonly OPTIONS = {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  } as const;
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return argon2.hash(password, PasswordHasher.OPTIONS);
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** Burns the same CPU time as a real verification, so login timing doesn't reveal unknown emails. */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash("dummy-password-for-timing");
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
