import { create } from "zustand";

export type PondWishStatus = "drifting" | "fulfilled";
export type WishVisibility = "public" | "private";

export type PondWish = {
  id: string;
  userId: string;
  content: string;
  status: PondWishStatus;
  createdAt: string;
  blessingCount: number;
  visibility: WishVisibility;
  repaymentContent?: string;
  featured?: boolean;
};

type WishStore = {
  wishes: PondWish[];
  entryNotice: string;
  addWish: (content: string, visibility: WishVisibility) => PondWish;
  blessWish: (id: string) => void;
  fulfillWish: (id: string, repaymentContent: string) => void;
  clearEntryNotice: () => void;
};

const wishLines = [
  "愿这次努力都有回响，愿家人平安喜乐。",
  "希望期末考试顺利通过，作文不要跑题。",
  "希望找到喜欢的工作，面试时能稳定表达。",
  "愿心想事成，也愿每天都有一点小进步。",
  "希望身体健康，睡眠变好，不再焦虑。",
  "希望六级听力少慌一点，阅读能看懂关键词。",
  "愿朋友顺顺利利，所有等待都有好消息。",
  "希望写作模板背得住，考场上脑子别空白。",
  "愿自己更勇敢一点，别被临场紧张打败。",
  "希望论文顺利，老师提的问题都能答上来。",
  "愿每天都能认真生活，也能开心一点。",
  "希望这次四六级能稳稳发挥，别留遗憾。",
  "愿新的计划都能慢慢实现，不急不躁。",
  "希望家人身体健康，万事顺遂。",
  "愿我能遇见更好的自己，也遇见温柔的人。",
  "希望考前能睡好，考试时心态稳住。",
  "愿所想之事都有眉目，愿所行之路有光。",
  "希望英语作文能写得完整，字也别乱。",
  "愿今天开始的改变，都能被时间看见。",
  "希望下一次查分的时候，可以笑出来。",
];

const mockUserIds = [
  "喵友A7F3",
  "喵友C2E9",
  "喵友B1D8",
  "喵友D9G6",
  "喵友E3K1",
  "喵友F8M2",
  "喵友G5N7",
  "喵友H2Q4",
  "喵友J6R9",
  "喵友K1S5",
  "喵友L7T2",
  "喵友M4U8",
  "喵友N9V1",
  "喵友P3W6",
  "喵友Q8X4",
  "喵友R2Y7",
  "喵友S5Z9",
  "喵友T1A6",
  "喵友U4B2",
  "喵友V7C5",
];

const now = new Date("2026-06-18T10:24:00+08:00");

function formatDate(date: Date) {
  const yyyy = date.getFullYear();
  const mm = `${date.getMonth() + 1}`.padStart(2, "0");
  const dd = `${date.getDate()}`.padStart(2, "0");
  const hh = `${date.getHours()}`.padStart(2, "0");
  const min = `${date.getMinutes()}`.padStart(2, "0");

  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function createMockWishes(): PondWish[] {
  return wishLines.map((content, index) => {
    const date = new Date(now.getTime() - index * 1000 * 60 * 28);

    return {
      id: `leaf-${String(index + 1).padStart(2, "0")}`,
      userId: mockUserIds[index] ?? `喵友${String(index + 1).padStart(4, "0")}`,
      content,
      status: index % 7 === 0 ? "fulfilled" : "drifting",
      createdAt: formatDate(date),
      blessingCount: 42 + index * 11,
      visibility: "public",
      repaymentContent: index % 7 === 0 ? "愿望已经有了好消息，回来把喜悦归档在这里。" : undefined,
      featured: index % 5 === 0,
    };
  });
}

export const useWishStore = create<WishStore>((set, get) => ({
  wishes: createMockWishes(),
  entryNotice: "",
  addWish: (content, visibility) => {
    const wish: PondWish = {
      id: `leaf-${Date.now().toString(36)}`,
      userId: `喵友${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      content,
      status: "drifting",
      createdAt: formatDate(new Date()),
      blessingCount: 0,
      visibility,
    };

    set((state) => ({
      wishes: [wish, ...state.wishes],
      entryNotice: "愿叶已入池，正在漂流中。",
    }));

    return wish;
  },
  blessWish: (id) =>
    set((state) => ({
      wishes: state.wishes.map((wish) =>
        wish.id === id
          ? { ...wish, blessingCount: wish.blessingCount + 1 }
          : wish
      ),
    })),
  fulfillWish: (id, repaymentContent) =>
    set((state) => ({
      wishes: state.wishes.map((wish) =>
        wish.id === id
          ? {
              ...wish,
              status: "fulfilled",
              repaymentContent,
              blessingCount: Math.max(wish.blessingCount, wish.blessingCount + 8),
            }
          : wish
      ),
      entryNotice: get().wishes.some((wish) => wish.id === id)
        ? "还愿已归档，祈福牌已挂上墙。"
        : state.entryNotice,
    })),
  clearEntryNotice: () => set({ entryNotice: "" }),
}));
