"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/Button";

type ModalProps = {
  title: string;
  open: boolean;
  children: ReactNode;
  onClose: () => void;
};

export function Modal({ title, open, children, onClose }: ModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#2d2a26]/35 px-4 py-5 backdrop-blur-sm">
      <div className="motion-page max-h-[88vh] w-full max-w-[430px] overflow-y-auto rounded-[30px] border border-[#eadbc5] bg-[#fffdf8] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="ink-title text-xl font-black">{title}</h2>
          <Button className="min-h-10 px-4 py-2" onClick={onClose} variant="ghost">
            关闭
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
