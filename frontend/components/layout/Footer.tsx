import Link from "next/link";
import Logo from "@/components/ui/Logo";

const links = [
  { href: "/features", label: "Features" },
  { href: "/industries", label: "Industries" },
  { href: "/services", label: "Plans" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/dashboard", label: "Control tower" },
];

export default function Footer() {
  return (
    <footer className="border-t border-[var(--border)]">
      <div className="wrap flex flex-col gap-8 py-12 md:flex-row md:items-start md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-[var(--text-muted)]">Live freight tracking, marked every 30 km.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-3 text-[15px] font-semibold text-[var(--text-secondary)] md:max-w-md md:justify-end">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-[var(--text)]">{l.label}</Link>
          ))}
        </nav>
      </div>
      <div className="wrap pb-10 text-sm text-[var(--text-muted)]">© {new Date().getFullYear()} Waystone</div>
    </footer>
  );
}
