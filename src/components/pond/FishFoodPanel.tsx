"use client";

import { useEffect, useRef } from "react";

import { GardenArt } from "./GardenArt";
import { BrandIcon } from "@/components/brand/BrandIcon";
import { usePondStore } from "@/src/stores/usePondStore";

export function FishFoodPanel({ disabled = false }: { disabled?: boolean }) {
  const foodBalance = usePondStore((state) => state.foodBalance);
  const requestFeedAt = usePondStore((state) => state.requestFeedAt);
  const buyPromptOpen = usePondStore((state) => state.buyPromptOpen);
  const addFood = usePondStore((state) => state.addFood);
  const closeBuyPrompt = usePondStore((state) => state.closeBuyPrompt);
  const intervalRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    },
    [],
  );

  function feedOnce() {
    requestFeedAt({ reason: "self" });
  }

  function stopContinuousFeed() {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  function startContinuousFeed() {
    stopContinuousFeed();
    feedOnce();
    intervalRef.current = window.setInterval(feedOnce, 400);
  }

  return (
    <div className="garden-feeding">
      <div className="garden-feeding__balance">
        <BrandIcon name="pond" />
        <GardenArt name="feed" />
        <div>
          <p>我的鱼粮</p>
          <p className="garden-feeding__number">
            <strong key={foodBalance} data-food-balance>
              {foodBalance}
            </strong>
            <span>份</span>
          </p>
        </div>
        <span className="garden-feeding__label">一粒小小的好运</span>
      </div>
      <button
        className="garden-button garden-feeding__button"
        disabled={disabled}
        onBlur={stopContinuousFeed}
        onClick={(event) => {
          if (event.detail === 0) feedOnce();
        }}
        onPointerCancel={stopContinuousFeed}
        onPointerDown={(event) => {
          if (event.button === 0) startContinuousFeed();
        }}
        onPointerLeave={stopContinuousFeed}
        onPointerUp={stopContinuousFeed}
        type="button"
      >
        投喂一次 <span aria-hidden="true">→</span>
      </button>
      <p className="garden-feeding__hint">每次 1 份 · 长按可连续投喂</p>
      {buyPromptOpen ? (
        <div className="garden-feeding__empty" role="status">
          <p>
            <strong>鱼粮用完啦</strong>
          </p>
          <p>本地体验可模拟补充，不会产生真实支付。</p>
          <div>
            <button className="garden-button" onClick={() => addFood(128)} type="button">
              模拟补充 128 份
            </button>
            <button className="garden-text-link" onClick={closeBuyPrompt} type="button">
              稍后
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
