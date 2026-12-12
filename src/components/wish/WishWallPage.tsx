"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { GardenPageIntro } from "@/components/brand/GardenPageIntro";
import { WishLeafModal } from "@/src/components/wish/WishLeafModal";
import { usePondStore } from "@/src/stores/usePondStore";
import { useWishStore, type PondWish } from "@/src/stores/useWishStore";

type WallTab = "all" | "latest" | "featured" | "fulfilled";

const tabs: Array<{ id: WallTab; label: string }> = [
  { id: "all", label: "全部" },
  { id: "latest", label: "最新" },
  { id: "featured", label: "精选" },
  { id: "fulfilled", label: "已还愿" },
];

export function WishWallPage() {
  const router = useRouter();
  const wishes = useWishStore((state) => state.wishes);
  const blessWish = useWishStore((state) => state.blessWish);
  const requestFeedAt = usePondStore((state) => state.requestFeedAt);
  const [tab, setTab] = useState<WallTab>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query.trim());
  const selectedWish = selectedId ? wishes.find((wish) => wish.id === selectedId) ?? null : null;

  const filtered = useMemo(() => {
    let next = wishes.filter((wish) => wish.visibility === "public");

    if (tab === "latest") {
      next = [...next].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    if (tab === "featured") {
      next = next.filter((wish) => wish.featured);
    }
    if (tab === "fulfilled") {
      next = next.filter((wish) => wish.status === "fulfilled");
    }
    if (deferredQuery) {
      next = next.filter((wish) => wish.content.includes(deferredQuery) || wish.userId.includes(deferredQuery));
    }

    return next;
  }, [deferredQuery, tab, wishes]);

  function feedForWish() {
    requestFeedAt({ reason: "blessing" });
    setSelectedId(null);
    router.push("/koi-pond");
  }

  return (
    <MobileFrame>
      <main className="garden-community garden-wall bottom-safe px-4 py-8">
        <section className="mx-auto max-w-7xl">
          <GardenPageIntro
            eyebrow="愿叶归集 / 把祝福留在这里"
            title="愿望墙"
            description="每一片愿叶，都藏着一份期待。送一句祝福，陪正在努力的人一起向前。"
            icon="wish"
            action={<Link className="garden-button" href="/write-wish">写下我的心愿 <span aria-hidden="true">↗</span></Link>}
          />

          <div className="mt-8 grid gap-4 md:grid-cols-[1fr_320px]">
            <div className="liquid-glass grid grid-cols-4 gap-1 rounded-[28px] p-2">
              {tabs.map((item) => (
                <button
                  className={`liquid-nav-item tap-surface min-h-11 rounded-full px-2 py-2 text-sm font-medium ${
                    tab === item.id ? "is-active" : ""
                  }`}
                  key={item.id}
                  aria-pressed={tab === item.id}
                  onClick={() => setTab(item.id)}
                  type="button"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <input
              aria-label="搜索愿望关键词"
              className="field-glass min-h-12 rounded-full px-5 font-bold text-[#49311f] outline-none"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索愿望关键词"
              value={query}
            />
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((wish) => (
              <WishCard key={wish.id} onClick={() => setSelectedId(wish.id)} wish={wish} />
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="glass-card mt-8 rounded-[30px] p-8 text-center">
              <p className="text-lg font-black text-[#49311f]">还没有找到匹配的愿望</p>
              <p className="mt-2 text-sm font-bold leading-7 text-[#8c623b]">
                换个关键词试试，或者先写下自己的第一片愿叶。
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  className="tap-surface min-h-11 rounded-full border border-[#d8bc91] px-5 py-2 text-sm font-black text-[#8c623b]"
                  onClick={() => setQuery("")}
                  type="button"
                >
                  清空搜索
                </button>
                <Link
                  className="garden-button"
                  href="/write-wish"
                >
                  写下我的心愿
                </Link>
              </div>
            </div>
          ) : null}
        </section>

        {selectedWish ? (
          <WishLeafModal
            wish={selectedWish}
            onBless={() => blessWish(selectedWish.id)}
            onClose={() => setSelectedId(null)}
            onFeed={feedForWish}
          />
        ) : null}
      </main>
    </MobileFrame>
  );
}

function WishCard({ wish, onClick }: { wish: PondWish; onClick: () => void }) {
  const fulfilled = wish.status === "fulfilled";

  return (
    <button
      className="garden-wish-card"
      onClick={onClick}
      type="button"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="garden-wish-card__author">{wish.userId}</p>
          <p className="garden-wish-card__date">{wish.createdAt}</p>
        </div>
        <span className={`garden-status ${fulfilled ? "garden-status--fulfilled" : ""}`}>
          {fulfilled ? "已还愿" : "漂流中"}
        </span>
      </div>
      <p className="garden-wish-card__content line-clamp-3">
        {wish.content}
      </p>
      <div className="garden-wish-card__footer">
        <span>{wish.blessingCount} 句祝福</span>
        <span>查看详情</span>
      </div>
    </button>
  );
}
