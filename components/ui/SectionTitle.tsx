type SectionTitleProps = {
  eyebrow?: string;
  title: string;
  description?: string;
};

export function SectionTitle({ eyebrow, title, description }: SectionTitleProps) {
  return (
    <div className="space-y-2">
      {eyebrow ? (
        <p className="text-sm font-bold text-[#b8813d]">{eyebrow}</p>
      ) : null}
      <h2 className="ink-title text-2xl font-black leading-tight">{title}</h2>
      {description ? (
        <p className="text-sm leading-7 text-[#795d46]">{description}</p>
      ) : null}
    </div>
  );
}
