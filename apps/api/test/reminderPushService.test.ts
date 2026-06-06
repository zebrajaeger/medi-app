import { describe, expect, it } from "vitest";
import {
  ReminderPushService,
  ReminderPushValidationError,
} from "../src/services/reminderPushService.js";

function createService(vapidPublicKey: string | null): ReminderPushService {
  const records = new Map<
    string,
    {
      id: string;
      userId: string;
      endpoint: string;
      p256dh: string;
      auth: string;
      expirationTime: Date | null;
      isActive: boolean;
    }
  >();

  const store = {
    async countActiveByUserId(userId: string) {
      return Array.from(records.values()).filter(
        (record) => record.userId === userId && record.isActive,
      ).length;
    },
    async upsertByEndpoint(
      userId: string,
      input: { endpoint: string; p256dh: string; auth: string; expirationTime: Date | null },
    ) {
      const existing = records.get(input.endpoint);
      const saved = {
        id: existing?.id ?? `sub-${records.size + 1}`,
        userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        expirationTime: input.expirationTime,
        isActive: true,
      };
      records.set(input.endpoint, saved);
      return saved;
    },
    async deactivateByEndpoint(userId: string, endpoint: string) {
      const existing = records.get(endpoint);
      if (!existing || existing.userId !== userId || !existing.isActive) {
        return 0;
      }
      records.set(endpoint, {
        ...existing,
        isActive: false,
      });
      return 1;
    },
  };

  return new ReminderPushService(store, vapidPublicKey);
}

describe("ReminderPushService", () => {
  it("handles subscribe/unsubscribe and status", async () => {
    const service = createService("test-public-key");

    const before = await service.getStatus("user-1");
    expect(before).toMatchObject({
      configured: true,
      activeSubscriptions: 0,
    });

    const subscribed = await service.upsertSubscription("user-1", {
      endpoint: "https://push.example.org/abc",
      keys: {
        p256dh: "p256dh-key",
        auth: "auth-key",
      },
      expirationTime: null,
    });
    expect(subscribed.activeSubscriptions).toBe(1);

    const unsubscribed = await service.deactivateSubscription(
      "user-1",
      "https://push.example.org/abc",
    );
    expect(unsubscribed.activeSubscriptions).toBe(0);
  });

  it("fails when push config is missing", async () => {
    const service = createService(null);

    await expect(
      service.upsertSubscription("user-1", {
        endpoint: "https://push.example.org/abc",
        keys: {
          p256dh: "p256dh-key",
          auth: "auth-key",
        },
      }),
    ).rejects.toThrow(ReminderPushValidationError);
  });
});
