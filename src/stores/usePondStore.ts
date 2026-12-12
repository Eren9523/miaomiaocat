import { create } from "zustand";

export type FeedRequest = {
  id: number;
  x?: number;
  y?: number;
  reason?: "self" | "blessing";
};

type PondStore = {
  foodBalance: number;
  feedRequest: FeedRequest;
  handledFeedRequestId: number;
  buyPromptOpen: boolean;
  requestFeedAt: (point?: { x?: number; y?: number; reason?: FeedRequest["reason"] }) => void;
  markFeedHandled: (id: number) => void;
  consumeFood: () => boolean;
  addFood: (amount: number) => void;
  showBuyPrompt: () => void;
  closeBuyPrompt: () => void;
};

export const usePondStore = create<PondStore>((set, get) => ({
  foodBalance: 520,
  feedRequest: { id: 0 },
  handledFeedRequestId: 0,
  buyPromptOpen: false,
  requestFeedAt: (point) =>
    set((state) => ({
      feedRequest: {
        id: state.feedRequest.id + 1,
        x: point?.x,
        y: point?.y,
        reason: point?.reason ?? "self",
      },
    })),
  markFeedHandled: (id) => set({ handledFeedRequestId: id }),
  consumeFood: () => {
    const current = get().foodBalance;
    if (current <= 0) {
      set({ buyPromptOpen: true });
      return false;
    }

    set({ foodBalance: current - 1, buyPromptOpen: false });
    return true;
  },
  addFood: (amount) =>
    set((state) => ({
      foodBalance: state.foodBalance + amount,
      buyPromptOpen: false,
    })),
  showBuyPrompt: () => set({ buyPromptOpen: true }),
  closeBuyPrompt: () => set({ buyPromptOpen: false }),
}));
