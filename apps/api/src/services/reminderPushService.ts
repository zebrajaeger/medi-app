import type { PrismaClient } from "@prisma/client";

export class ReminderPushValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ReminderPushValidationError";
  }
}

export interface ReminderPushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  expirationTime?: string | number | null;
}

interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: Date | null;
  isActive: boolean;
}

interface ReminderPushStore {
  countActiveByUserId(userId: string): Promise<number>;
  upsertByEndpoint(userId: string, input: {
    endpoint: string;
    p256dh: string;
    auth: string;
    expirationTime: Date | null;
  }): Promise<PushSubscriptionRecord>;
  deactivateByEndpoint(userId: string, endpoint: string): Promise<number>;
}

export interface ReminderPushStatus {
  configured: boolean;
  vapidPublicKey: string | null;
  activeSubscriptions: number;
}

export class ReminderPushService {
  public constructor(
    private readonly store: ReminderPushStore,
    private readonly vapidPublicKey: string | null,
  ) {}

  public static fromPrisma(prisma: PrismaClient): ReminderPushService {
    const store: ReminderPushStore = {
      async countActiveByUserId(userId) {
        return prisma.pushSubscription.count({
          where: {
            userId,
            isActive: true,
          },
        });
      },
      async upsertByEndpoint(userId, input) {
        const record = await prisma.pushSubscription.upsert({
          where: {
            endpoint: input.endpoint,
          },
          create: {
            userId,
            endpoint: input.endpoint,
            p256dh: input.p256dh,
            auth: input.auth,
            expirationTime: input.expirationTime,
            isActive: true,
          },
          update: {
            userId,
            p256dh: input.p256dh,
            auth: input.auth,
            expirationTime: input.expirationTime,
            isActive: true,
          },
        });

        return {
          id: record.id,
          userId: record.userId,
          endpoint: record.endpoint,
          p256dh: record.p256dh,
          auth: record.auth,
          expirationTime: record.expirationTime,
          isActive: record.isActive,
        };
      },
      async deactivateByEndpoint(userId, endpoint) {
        const result = await prisma.pushSubscription.updateMany({
          where: {
            userId,
            endpoint,
            isActive: true,
          },
          data: {
            isActive: false,
          },
        });
        return result.count;
      },
    };

    return new ReminderPushService(store, sanitizeVapidPublicKey(process.env.VAPID_PUBLIC_KEY ?? null));
  }

  public async getStatus(userId: string): Promise<ReminderPushStatus> {
    const activeSubscriptions = await this.store.countActiveByUserId(userId);

    return {
      configured: this.vapidPublicKey !== null,
      vapidPublicKey: this.vapidPublicKey,
      activeSubscriptions,
    };
  }

  public async upsertSubscription(
    userId: string,
    input: ReminderPushSubscriptionInput,
  ): Promise<ReminderPushStatus> {
    if (!this.vapidPublicKey) {
      throw new ReminderPushValidationError("Push ist nicht konfiguriert (VAPID_PUBLIC_KEY fehlt).");
    }

    const sanitized = sanitizePushInput(input);
    await this.store.upsertByEndpoint(userId, sanitized);
    return this.getStatus(userId);
  }

  public async deactivateSubscription(userId: string, endpoint: string): Promise<ReminderPushStatus> {
    const normalizedEndpoint = sanitizeEndpoint(endpoint);
    await this.store.deactivateByEndpoint(userId, normalizedEndpoint);
    return this.getStatus(userId);
  }
}

function sanitizeVapidPublicKey(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed;
}

function sanitizePushInput(input: ReminderPushSubscriptionInput): {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: Date | null;
} {
  const endpoint = sanitizeEndpoint(input.endpoint);
  const p256dh = sanitizePushKey(input.keys?.p256dh, "p256dh");
  const auth = sanitizePushKey(input.keys?.auth, "auth");
  const expirationTime = parseExpirationTime(input.expirationTime ?? null);

  return {
    endpoint,
    p256dh,
    auth,
    expirationTime,
  };
}

function sanitizeEndpoint(value: unknown): string {
  if (typeof value !== "string") {
    throw new ReminderPushValidationError("Push-Endpoint fehlt.");
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new ReminderPushValidationError("Push-Endpoint fehlt.");
  }

  try {
    const parsed = new URL(trimmed);
    if (!parsed.protocol.startsWith("https")) {
      throw new ReminderPushValidationError("Push-Endpoint muss HTTPS sein.");
    }
  } catch {
    throw new ReminderPushValidationError("Push-Endpoint ist ungueltig.");
  }

  return trimmed;
}

function sanitizePushKey(value: unknown, keyName: string): string {
  if (typeof value !== "string") {
    throw new ReminderPushValidationError(`Push-Key ${keyName} fehlt.`);
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new ReminderPushValidationError(`Push-Key ${keyName} fehlt.`);
  }
  if (trimmed.length > 512) {
    throw new ReminderPushValidationError(`Push-Key ${keyName} ist ungueltig.`);
  }

  return trimmed;
}

function parseExpirationTime(value: string | number | null): Date | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new ReminderPushValidationError("expirationTime ist ungueltig.");
    }
    return parsed;
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new ReminderPushValidationError("expirationTime ist ungueltig.");
    }
    return parsed;
  }

  throw new ReminderPushValidationError("expirationTime ist ungueltig.");
}
