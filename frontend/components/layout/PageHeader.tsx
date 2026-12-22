interface PageHeaderProps {
  title: string;
  intro: string;
}

export default function PageHeader({ title, intro }: PageHeaderProps) {
  return (
    <header className="wrap grid gap-6 pt-14 pb-14 sm:pt-20 lg:grid-cols-[1.5fr_1fr] lg:items-end lg:gap-16">
      <h1 className="display !text-[clamp(2.5rem,1.6rem+4vw,4.75rem)]">{title}</h1>
      <p className="lede">{intro}</p>
    </header>
  );
}
