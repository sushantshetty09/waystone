import Link from "next/link";
import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";
import { blogPosts } from "@/lib/blog-data";

export const metadata: Metadata = { title: "Blog | Waystone", description: "Notes on freight tracking, routing and running a control tower." };

export default function BlogPage() {
  return (
    <>
      <Navbar />
      <main>
        <PageHeader title="Notes from the road" intro="How freight tracking works, where it breaks, and what we do about it." />
        <div className="wrap pb-24">
          {blogPosts.map((post) => (
            <article key={post.slug} className="border-t border-[var(--border)]">
              <Link href={`/blog/${post.slug}`} className="group grid gap-x-12 gap-y-2 py-8 md:grid-cols-[1.4fr_1fr]">
                <h2 className="text-2xl font-extrabold tracking-[-0.03em] leading-tight group-hover:underline decoration-[var(--marker)] decoration-[3px] underline-offset-4">{post.title}</h2>
                <div>
                  <p className="text-[var(--text-secondary)]">{post.excerpt}</p>
                  <p className="mt-3 text-sm text-[var(--text-muted)]">{post.category}, {post.readingTime}</p>
                </div>
              </Link>
            </article>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}
