"use client";

type ToastProps = {
  message: string;
};

export function Toast({ message }: ToastProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="motion-page fixed left-1/2 top-5 z-50 w-[min(360px,calc(100vw-32px))] -translate-x-1/2 rounded-full border border-[#eadbc5] bg-[#fffdf8] px-5 py-3 text-center text-sm font-bold text-[#6f4b32] shadow-[0_18px_40px_rgba(111,75,50,0.2)]"
    >
      {message}
    </div>
  );
}
