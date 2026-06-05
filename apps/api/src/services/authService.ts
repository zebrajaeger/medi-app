import { randomBytes } from "node:crypto";
import type { AuthRepository } from "../repositories/authRepository.js";
import { verifyPassword } from "./passwordService.js";

export const SESSION_COOKIE_NAME = "medi_session";
const SESSION_TTL_DAYS = 30;

export interface AuthUser {
  id: string;
  username: string;
}

export interface LoginResult {
  user: AuthUser;
  sessionToken: string;
  expiresAt: Date;
}

export class AuthService {
  public constructor(private readonly authRepository: AuthRepository) {}

  public async login(username: string, password: string): Promise<LoginResult | null> {
    const user = await this.authRepository.findUserByUsername(username);

    if (!user) {
      return null;
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);
    if (!passwordMatches) {
      return null;
    }

    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
    const sessionToken = randomBytes(48).toString("hex");

    await this.authRepository.createSession({
      userId: user.id,
      token: sessionToken,
      expiresAt,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
      },
      sessionToken,
      expiresAt,
    };
  }

  public async validateSession(sessionToken: string): Promise<AuthUser | null> {
    const session = await this.authRepository.findSessionByToken(sessionToken);

    if (!session) {
      return null;
    }

    if (session.expiresAt <= new Date()) {
      await this.authRepository.deleteSessionByToken(sessionToken);
      return null;
    }

    return {
      id: session.user.id,
      username: session.user.username,
    };
  }

  public async logout(sessionToken: string): Promise<void> {
    await this.authRepository.deleteSessionByToken(sessionToken);
  }
}

