export type CatalogType = "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";

export interface CatalogItemRecord {
  id: string;
  userId: string;
  type: CatalogType;
  key: string;
  label: string;
  metadata: Record<string, unknown> | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CatalogItemInput {
  userId: string;
  type: CatalogType;
  key: string;
  label: string;
  metadata?: Record<string, unknown>;
  isActive?: boolean;
}

export interface CatalogItemStore {
  create(args: { data: Omit<CatalogItemRecord, "id" | "createdAt" | "updatedAt"> }): Promise<CatalogItemRecord>;
  findMany(args: { where: { userId: string; type?: CatalogType } }): Promise<CatalogItemRecord[]>;
  upsert(args: {
    where: { userId_type_key: { userId: string; type: CatalogType; key: string } };
    create: Omit<CatalogItemRecord, "id" | "createdAt" | "updatedAt">;
    update: Partial<Omit<CatalogItemRecord, "id" | "userId" | "type" | "key" | "createdAt" | "updatedAt">>;
  }): Promise<CatalogItemRecord>;
}

export class CatalogRepository {
  public constructor(private readonly store: CatalogItemStore) {}

  public async createCatalogItem(input: CatalogItemInput): Promise<CatalogItemRecord> {
    return this.store.create({
      data: {
        userId: input.userId,
        type: input.type,
        key: input.key,
        label: input.label,
        metadata: input.metadata ?? null,
        isActive: input.isActive ?? true,
      },
    });
  }

  public async upsertCatalogItem(input: CatalogItemInput): Promise<CatalogItemRecord> {
    return this.store.upsert({
      where: {
        userId_type_key: {
          userId: input.userId,
          type: input.type,
          key: input.key,
        },
      },
      create: {
        userId: input.userId,
        type: input.type,
        key: input.key,
        label: input.label,
        metadata: input.metadata ?? null,
        isActive: input.isActive ?? true,
      },
      update: {
        label: input.label,
        metadata: input.metadata ?? null,
        isActive: input.isActive ?? true,
      },
    });
  }

  public async listCatalogItems(userId: string, type?: CatalogType): Promise<CatalogItemRecord[]> {
    return this.store.findMany({
      where: {
        userId,
        ...(type ? { type } : {}),
      },
    });
  }
}

