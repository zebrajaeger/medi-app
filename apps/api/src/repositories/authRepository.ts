import type { PrismaClient } from "@prisma/client";

export interface AuthUserRecord {
  id: string;
  username: string;
  passwordHash: string;
}

export interface AuthSessionRecord {
  id: string;
  token: string;
  userId: string;
  expiresAt: Date;
  user: {
    id: string;
    username: string;
  };
}

export interface AuthRepository {
  findUserByUsername(username: string): Promise<AuthUserRecord | null>;
  createSession(input: {
    userId: string;
    token: string;
    expiresAt: Date;
  }): Promise<AuthSessionRecord>;
  findSessionByToken(token: string): Promise<AuthSessionRecord | null>;
  deleteSessionByToken(token: string): Promise<void>;
}

export class PrismaAuthRepository implements AuthRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async findUserByUsername(username: string): Promise<AuthUserRecord | null> {
    return this.prisma.user.findUnique({
      where: {
        username,
      },
      select: {
        id: true,
        username: true,
        passwordHash: true,
      },
    });
  }

  public async createSession(input: {
    userId: string;
    token: string;
    expiresAt: Date;
  }): Promise<AuthSessionRecord> {
    return this.prisma.session.create({
      data: {
        userId: input.userId,
        token: input.token,
        expiresAt: input.expiresAt,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    });
  }

  public async findSessionByToken(token: string): Promise<AuthSessionRecord | null> {
    return this.prisma.session.findUnique({
      where: {
        token,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    });
  }

  public async deleteSessionByToken(token: string): Promise<void> {
    await this.prisma.session.deleteMany({
      where: {
        token,
      },
    });
  }
}

