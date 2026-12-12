"use client";

import { useEffect, useRef } from "react";

type ToastProps = {
  message: string;
  onDismiss: () => void;
  durationMs?: number;
};

export function Toast({ message, onDismiss, durationMs = 3200 }: ToastProps) {
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!message) {
      return;
    }

    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [durationMs, message]);

  if (!message) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      role="status"
      className="motion-page pointer-events-none fixed left-1/2 top-5 z-50 w-[min(360px,calc(100vw-32px))] -translate-x-1/2 rounded-full border border-[#eadbc5] bg-[#fffdf8] px-5 py-3 text-center text-sm font-bold text-[#6f4b32] shadow-[0_18px_40px_rgba(111,75,50,0.2)]"
    >
      {message}
    </div>
  );
}
