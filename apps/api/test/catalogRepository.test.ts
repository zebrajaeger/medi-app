import { describe, expect, it } from "vitest";
import {
  CatalogRepository,
  type CatalogItemRecord,
  type CatalogItemStore,
} from "../src/repositories/catalogRepository.js";

function createCatalogStore(): CatalogItemStore {
  const records: CatalogItemRecord[] = [];

  return {
    async create(args) {
      const now = new Date();
      const record: CatalogItemRecord = {
        id: `catalog-${records.length + 1}`,
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      records.push(record);
      return record;
    },
    async findMany(args) {
      return records.filter((item) => {
        if (item.userId !== args.where.userId) {
          return false;
        }
        if (args.where.type && item.type !== args.where.type) {
          return false;
        }
        return true;
      });
    },
    async upsert(args) {
      const idx = records.findIndex(
        (item) =>
          item.userId === args.where.userId_type_key.userId &&
          item.type === args.where.userId_type_key.type &&
          item.key === args.where.userId_type_key.key,
      );

      if (idx >= 0) {
        const updated: CatalogItemRecord = {
          ...records[idx],
          ...args.update,
          updatedAt: new Date(),
        };
        records[idx] = updated;
        return updated;
      }

      const now = new Date();
      const created: CatalogItemRecord = {
        id: `catalog-${records.length + 1}`,
        ...args.create,
        createdAt: now,
        updatedAt: now,
      };
      records.push(created);
      return created;
    },
  };
}

describe("CatalogRepository", () => {
  it("creates and queries catalog records for a user", async () => {
    const repository = new CatalogRepository(createCatalogStore());

    await repository.createCatalogItem({
      userId: "user-1",
      type: "EVENT_AREA",
      key: "ramipril",
      label: "Ramipril",
      metadata: { values: [2.5, 5] },
    });

    await repository.createCatalogItem({
      userId: "user-1",
      type: "EVENT_ITEM:koffein",
      key: "espresso",
      label: "Espresso",
    });

    const medications = await repository.listCatalogItems("user-1", "EVENT_AREA");
    const all = await repository.listCatalogItems("user-1");

    expect(medications).toHaveLength(1);
    expect(all).toHaveLength(2);
    expect(medications[0]?.key).toBe("ramipril");
  });

  it("upserts existing catalog records", async () => {
    const repository = new CatalogRepository(createCatalogStore());

    await repository.upsertCatalogItem({
      userId: "user-1",
      type: "CONTEXT",
      key: "working",
      label: "Bei der Arbeit",
    });

    await repository.upsertCatalogItem({
      userId: "user-1",
      type: "CONTEXT",
      key: "working",
      label: "Arbeit",
    });

    const contexts = await repository.listCatalogItems("user-1", "CONTEXT");
    expect(contexts).toHaveLength(1);
    expect(contexts[0]?.label).toBe("Arbeit");
  });
});
