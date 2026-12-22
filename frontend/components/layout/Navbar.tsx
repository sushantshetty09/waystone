"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import Logo from "@/components/ui/Logo";
import ThemeToggle from "@/components/ui/ThemeToggle";

const navLinks = [
  { href: "/features", label: "Features" },
  { href: "/industries", label: "Industries" },
  { href: "/services", label: "Plans" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const linkClass = (href: string) =>
    pathname.startsWith(href)
      ? "text-[var(--text)] underline decoration-[var(--marker)] decoration-[3px] underline-offset-[8px]"
      : "text-[var(--text-secondary)] hover:text-[var(--text)]";

  return (
    <div className="sticky top-0 z-50 bg-[var(--bg)] border-b border-[var(--border)]">
      <div className="wrap flex h-16 items-center justify-between gap-6">
        <Link href="/" aria-label="Waystone home"><Logo /></Link>

        <nav aria-label="Main" className="hidden lg:flex items-center gap-7 text-[15px] font-semibold">
          {navLinks.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname === l.href ? "page" : undefined} className={linkClass(l.href)}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/dashboard" className="btn btn-primary btn-sm !hidden sm:!inline-flex">Control tower</Link>
          <button
            type="button"
            className="icon-btn lg:!hidden"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Main" className="wrap lg:hidden absolute inset-x-0 top-full bg-[var(--bg)] border-b border-[var(--border)] pb-6 shadow-[var(--shadow-lg)]">
          {navLinks.map((l) => (
            <Link key={l.href} href={l.href} className={`block border-b border-[var(--border)] py-3.5 text-lg font-bold ${linkClass(l.href)}`}>
              {l.label}
            </Link>
          ))}
          <Link href="/dashboard" className="btn btn-primary w-full mt-5">Control tower</Link>
        </nav>
      )}
    </div>
  );
}
