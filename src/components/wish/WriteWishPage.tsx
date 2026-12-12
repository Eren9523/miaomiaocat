"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { GardenPageIntro } from "@/components/brand/GardenPageIntro";
import { useWishStore, type WishVisibility } from "@/src/stores/useWishStore";

export function WriteWishPage() {
  const router = useRouter();
  const addWish = useWishStore((state) => state.addWish);
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<WishVisibility>("public");
  const [error, setError] = useState("");
  const count = content.length;

  function submitWish() {
    const trimmed = content.trim();

    if (trimmed.length < 4) {
      setError("心愿至少写 4 个字，猫猫才知道该把它送去哪里。");
      return;
    }

    if (trimmed.length > 200) {
      setError("心愿最多 200 字，先把最重要的愿望放进去。");
      return;
    }

    addWish(trimmed, visibility);
    startTransition(() => {
      router.push("/koi-pond");
    });
  }

  return (
    <MobileFrame>
      <main className="garden-community garden-write bottom-safe px-4 py-8">
        <section className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[0.86fr_1.14fr] lg:items-center">
          <GardenPageIntro eyebrow="愿叶入池 / 给未来的一封小信" title="写下心愿" description="将心中的愿望写下，化作一片愿叶，随水入池。愿你期待的事，正在慢慢发生。" icon="write" />

          <form
            className="glass-card garden-wish-form p-5 md:p-7"
            onSubmit={(event) => {
              event.preventDefault();
              submitWish();
            }}
          >
            <label className="block text-sm font-black text-[#6f4b32]" htmlFor="wish-content">
              写下你的心愿
            </label>
            <textarea
              className="field-glass mt-3 min-h-[220px] w-full resize-none rounded-xl p-5 text-base leading-8 text-[#435b4b] outline-none"
              id="wish-content"
              maxLength={220}
              onChange={(event) => {
                setContent(event.target.value);
                setError("");
              }}
              placeholder="比如：希望这次考试心态稳定，把会写的都写出来。"
              value={content}
            />
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className={count > 200 ? "font-bold text-[#ef4444]" : "font-bold text-[#a47b53]"}>
                {count}/200
              </span>
              {error ? <span className="font-bold text-[#ef4444]">{error}</span> : null}
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                ["public", "公开祈福", "愿叶会出现在锦鲤池和愿望墙。"],
                ["private", "仅自己可见", "本地记录，不放到公开愿望流。"],
              ].map(([value, title, copy]) => (
                <button
                  className={`garden-choice ${visibility === value ? "is-active" : ""}`}
                  aria-pressed={visibility === value}
                  key={value}
                  onClick={() => setVisibility(value as WishVisibility)}
                  type="button"
                >
                  <p className="font-black text-[#49311f]">{title}</p>
                  <p className="mt-1 text-sm leading-6 text-[#8c623b]">{copy}</p>
                </button>
              ))}
            </div>

            <button
              className="garden-button mt-7 w-full"
              type="submit"
            >
              化作愿叶
            </button>
          </form>
        </section>
      </main>
    </MobileFrame>
  );
}
