import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

type FieldProps = {
  label: string;
  hint?: string;
  children: ReactNode;
};

export function Field({ label, hint, children }: FieldProps) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-black text-[#4a3020]">{label}</span>
      {children}
      {hint ? <span className="block text-xs leading-5 text-[#92735a]">{hint}</span> : null}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className="field-glass min-h-12 w-full rounded-2xl px-4 text-sm text-[#2d2a26] outline-none transition focus:border-[#d79a3a] focus:ring-4 focus:ring-[#f8d99b]/40"
      {...props}
    />
  );
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className="field-glass w-full rounded-2xl px-4 py-3 text-sm leading-7 text-[#2d2a26] outline-none transition focus:border-[#d79a3a] focus:ring-4 focus:ring-[#f8d99b]/40"
      {...props}
    />
  );
}
