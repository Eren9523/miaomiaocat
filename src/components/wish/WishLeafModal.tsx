"use client";

import { useEffect, useRef } from "react";

import { BrandIcon } from "@/components/brand/BrandIcon";
import type { PondWish } from "@/src/stores/useWishStore";

type WishLeafModalProps = {
  wish: PondWish;
  onBless: () => void;
  onFeed: () => void;
  onClose: () => void;
};

export function WishLeafModal({ wish, onBless, onFeed, onClose }: WishLeafModalProps) {
  const fulfilled = wish.status === "fulfilled";
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      aria-labelledby="wish-dialog-title"
      className="garden-wish-dialog"
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      ref={dialogRef}
    >
      <article>
        <div className="garden-wish-dialog__header">
          <BrandIcon name="wish" />
          <div><p>许愿者 ID</p><h2 id="wish-dialog-title">{wish.userId}</h2></div>
          <button aria-label="关闭" className="garden-wish-dialog__close" onClick={onClose} type="button">×</button>
        </div>
        <p className="garden-wish-dialog__content">{wish.content}</p>
        <p className="garden-wish-dialog__date">{wish.createdAt}</p>
        <div className="garden-wish-dialog__blessings" aria-live="polite">已收到 {wish.blessingCount} 句祝福</div>
        {fulfilled && wish.repaymentContent ? (
          <div className="garden-wish-dialog__repayment"><p>已还愿</p><p>{wish.repaymentContent}</p></div>
        ) : null}
        <div className="garden-wish-dialog__actions">
          <button className="garden-button" onClick={onBless} type="button">送一句祝福 <span aria-hidden="true">↗</span></button>
          <button className="garden-button garden-button--outline" onClick={onFeed} type="button"><BrandIcon name="pond" /> 帮 Ta 喂一粒锦鲤粮</button>
        </div>
        <p className="garden-wish-dialog__note">你的善意，会让 TA 多一点被支持的感觉。</p>
      </article>
    </dialog>
  );
}
