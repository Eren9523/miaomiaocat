import {
  feedRecords,
  mockRepayments,
  mockWishes,
} from "@/data/mock";
import type {
  FeedRecord,
  GenerationProvider,
  GenerationRequestPayload,
  Repayment,
  Wish,
} from "@/types";

export type CloudflarePersistenceBindings = {
  /**
   * Keep these unknown until Cloudflare adapter types are installed.
   * This preserves the boundary without coupling the MVP to wrangler types.
   */
  DB?: unknown;
  KV?: unknown;
  R2?: unknown;
};

export type GenerationRecordInput = {
  id: string;
  provider: GenerationProvider;
  createdAt: string;
  payload: GenerationRequestPayload;
};

export type AppPersistence = {
  listWishes: () => Promise<Wish[]>;
  listRepayments: () => Promise<Repayment[]>;
  listFeedRecords: () => Promise<FeedRecord[]>;
  recordGeneration: (input: GenerationRecordInput) => Promise<void>;
};

export function createMockPersistence(): AppPersistence {
  return {
    async listWishes() {
      return mockWishes;
    },
    async listRepayments() {
      return mockRepayments;
    },
    async listFeedRecords() {
      return feedRecords;
    },
    async recordGeneration() {
      // Static MVP: the boundary exists, but records are not persisted yet.
    },
  };
}

export function createCloudflarePersistence(
  bindings?: CloudflarePersistenceBindings,
): AppPersistence {
  void bindings;

  return createMockPersistence();
}

export const appPersistence = createCloudflarePersistence();
