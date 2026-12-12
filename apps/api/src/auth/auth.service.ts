import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { UserDto } from "@amtsbrief/shared";
import { Prisma, type User } from "@prisma/client";
import { AppError } from "../common/app-error.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { PasswordHasher } from "./password-hasher.js";

export interface SessionPayload {
  sub: string;
}

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    uiLocale: user.uiLocale,
    createdAt: user.createdAt.toISOString(),
  };
}

/** Emails are compared case-insensitively by normalising them on write and on lookup. */
export const normaliseEmail = (email: string): string => email.trim().toLowerCase();

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async register(input: {
    email: string;
    password: string;
    uiLocale?: "en" | "zh" | "de" | undefined;
  }): Promise<User> {
    const email = normaliseEmail(input.email);
    const passwordHash = await this.hasher.hash(input.password);
    try {
      return await this.prisma.user.create({
        data: { email, passwordHash, ...(input.uiLocale ? { uiLocale: input.uiLocale } : {}) },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new AppError(
          "EMAIL_TAKEN",
          HttpStatus.CONFLICT,
          "An account with this email already exists.",
        );
      }
      throw e;
    }
  }

  async login(input: { email: string; password: string }): Promise<User> {
    const user = await this.prisma.user.findUnique({
      where: { email: normaliseEmail(input.email) },
    });
    const ok = user
      ? await this.hasher.verify(user.passwordHash, input.password)
      : await this.hasher.verifyAgainstDummy(input.password);
    if (!user || !ok) {
      throw new AppError(
        "INVALID_CREDENTIALS",
        HttpStatus.UNAUTHORIZED,
        "Email or password is incorrect.",
      );
    }
    return user;
  }

  issueToken(user: User): Promise<string> {
    return this.jwt.signAsync({ sub: user.id } satisfies SessionPayload);
  }

  /** Returns the user id for a valid token, or null for a missing/expired/forged one. */
  async verifyToken(token: string | undefined): Promise<string | null> {
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<SessionPayload>(token, { algorithms: ["HS256"] });
      return typeof payload.sub === "string" ? payload.sub : null;
    } catch {
      return null;
    }
  }

  async getUser(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }
}
