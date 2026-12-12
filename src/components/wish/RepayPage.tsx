"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { GardenPageIntro } from "@/components/brand/GardenPageIntro";
import { useWishStore } from "@/src/stores/useWishStore";

export function RepayPage() {
  const wishes = useWishStore((state) => state.wishes);
  const fulfillWish = useWishStore((state) => state.fulfillWish);
  const drifting = useMemo(
    () => wishes.filter((wish) => wish.visibility === "public" && wish.status !== "fulfilled"),
    [wishes]
  );
  const fulfilled = wishes.filter((wish) => wish.status === "fulfilled");
  const [selectedId, setSelectedId] = useState(drifting[0]?.id ?? "");
  const [content, setContent] = useState("");
  const [message, setMessage] = useState("");

  function submitRepay() {
    if (!selectedId) {
      setMessage("先选择一片要还愿的愿叶。");
      return;
    }
    if (content.trim().length < 4) {
      setMessage("还愿内容至少写 4 个字。");
      return;
    }

    fulfillWish(selectedId, content.trim());
    setSelectedId(drifting.find((wish) => wish.id !== selectedId)?.id ?? "");
    setContent("");
    setMessage("还愿完成，祈福牌已挂上墙。");
  }

  return (
    <MobileFrame>
      <main className="garden-community garden-repay bottom-safe px-4 py-8">
        <section className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          <div className="space-y-7">
            <GardenPageIntro eyebrow="心愿有回响 / 记下这份好消息" title="祈福牌墙" description="每一块木牌，都是一份心愿的寄托。愿望实现后，把好消息挂回墙上。" icon="wish" />

            <div className="glass-card rounded-[34px] p-5">
              <label className="text-sm font-black text-[#6f4b32]" htmlFor="repay-wish">
                选择一条愿望
              </label>
              <select
                className="field-glass mt-3 min-h-12 w-full rounded-2xl px-4 font-bold outline-none"
                disabled={drifting.length === 0}
                id="repay-wish"
                onChange={(event) => setSelectedId(event.target.value)}
                value={selectedId}
              >
                {drifting.length > 0 ? (
                  drifting.map((wish) => (
                    <option key={wish.id} value={wish.id}>
                      {wish.content.slice(0, 24)}
                    </option>
                  ))
                ) : (
                  <option value="">暂无可还愿的公开愿望</option>
                )}
              </select>

              <label className="mt-5 block text-sm font-black text-[#6f4b32]" htmlFor="repay-content">
                还愿内容
              </label>
              <textarea
                className="field-glass mt-3 min-h-[150px] w-full resize-none rounded-[26px] p-4 leading-8 outline-none"
                id="repay-content"
                onChange={(event) => {
                  setContent(event.target.value);
                  setMessage("");
                }}
                placeholder="比如：查分回来啦，这次真的顺利过了，谢谢这段时间的努力。"
                value={content}
              />
              {message ? <p className="mt-3 text-sm font-black text-[#9d4d2d]">{message}</p> : null}
              <button
                className="garden-button mt-5 w-full disabled:opacity-50"
                disabled={drifting.length === 0}
                onClick={submitRepay}
                type="button"
              >
                完成还愿
              </button>
              {drifting.length === 0 ? (
                <Link
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#fff2df] font-black text-[#9d4d2d]"
                  href="/write-wish"
                >
                  先写下一片新愿叶
                </Link>
              ) : null}
              <Link
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#d8bc91] font-black text-[#8c623b]"
                href="/wish-wall"
              >
                返回愿望墙
              </Link>
            </div>
          </div>

          <div className="garden-plaque-wall relative overflow-hidden rounded-2xl border border-[#e5e3d4] bg-[#f5f3e9] p-5">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage: "url('/assets/koi-pond/prayer-plaque-wall.webp')",
                backgroundPosition: "center",
                backgroundSize: "cover",
              }}
            />
            <div className="relative">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-black text-[#49311f]">木质祈福牌墙</h2>
                  <p className="mt-1 text-sm font-bold text-[#a47b53]">已还愿 {fulfilled.length} 条</p>
                </div>
                <span className="rounded-full bg-white/72 px-4 py-2 text-sm font-black text-[#9d4d2d]">
                  金红归档
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {fulfilled.map((wish) => (
                  <article className="prayer-plaque min-h-[210px] rounded-[20px] px-5 py-6 text-center shadow-[0_18px_40px_rgba(89,55,26,0.13)]" key={wish.id}>
                    <p className="mx-auto mb-3 h-3 w-3 rounded-full bg-[#9d4d2d]" />
                    <h3 className="text-xl font-black leading-8 text-[#5b351f]">{wish.content.slice(0, 18)}</h3>
                    <p className="mt-4 text-xs font-black text-[#9d4d2d]">已还愿</p>
                    <p className="mt-3 text-sm leading-7 text-[#6f4b32]">{wish.repaymentContent ?? "愿望已成，归档于此。"}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </MobileFrame>
  );
}
