import { notFound } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { blogPosts } from "@/lib/blog-data";

export function generateStaticParams() { return blogPosts.map((post) => ({ slug: post.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = blogPosts.find((p) => p.slug === slug);
  if (!post) return { title: "Post not found | Waystone" };
  return { title: `${post.title} | Waystone`, description: post.excerpt };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = blogPosts.find((p) => p.slug === slug);
  if (!post) return notFound();
  const date = new Date(post.date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  return (
    <>
      <Navbar />
      <main className="wrap py-14 sm:py-20">
        <article className="mx-auto max-w-[68ch]">
          <Link href="/blog" className="text-link">All posts</Link>
          <h1 className="title mt-8 !text-[clamp(2.1rem,1.5rem+2.6vw,3.5rem)]">{post.title}</h1>
          <p className="mt-5 border-b border-[var(--border)] pb-8 text-[15px] text-[var(--text-muted)]">
            {post.author}, {date}. {post.readingTime}.
          </p>
          <div className="mt-8 text-[18px] leading-[1.7]">
            {post.content.split("\n\n").map((para, i) =>
              para.startsWith("## ")
                ? <h2 key={i} className="mt-12 mb-4 text-2xl font-extrabold tracking-[-0.03em] leading-tight">{para.replace("## ", "")}</h2>
                : <p key={i} className="mb-5 whitespace-pre-line text-[var(--text-secondary)]">{para}</p>
            )}
          </div>
        </article>
      </main>
      <Footer />
    </>
  );
}
