type SealStampProps = {
  className?: string;
};

/** Small red seal-script stamp used next to titles, e.g. 喵喵庙. */
export function SealStamp({ className = "" }: SealStampProps) {
  return (
    <span
      aria-hidden
      className={`inline-grid grid-cols-2 gap-x-0.5 rounded-[5px] bg-[#b8442e] px-1.5 py-1 text-[9px] font-black leading-[1.1] text-[#fdeede] shadow-[0_3px_8px_rgba(160,55,35,0.28)] ${className}`}
    >
      <span>喵</span>
      <span>喵</span>
      <span>庙</span>
      <span>~</span>
    </span>
  );
}
