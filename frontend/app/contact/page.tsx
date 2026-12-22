"use client";
import { useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";
import { apiPost } from "@/lib/api";

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", company: "", message: "", website: "" });
  const [submitted, setSubmitted] = useState(false);

  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFailed(false);
    try {
      await apiPost("/contact", form);
      setSubmitted(true);
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Navbar />
      <main>
        <PageHeader title="Tell us what you move" intro="A few lines about your routes and fleet size is plenty to start with." />
        <section className="wrap pb-24">
          <div className="max-w-2xl">
            {submitted ? (
              <div role="status" className="notice good !p-6">
                <h2 className="text-xl font-extrabold">Message sent</h2>
                <p className="mt-1 text-[var(--text)] font-normal">Thank you for reaching out. We&apos;ll get back to you soon.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <label htmlFor="name" className="field-label">Name</label>
                    <input id="name" type="text" autoComplete="name" required maxLength={120} className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="email" className="field-label">Email</label>
                    <input id="email" type="email" autoComplete="email" required maxLength={254} className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label htmlFor="company" className="field-label">Company (optional)</label>
                  <input id="company" type="text" autoComplete="organization" maxLength={160} className="field" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="message" className="field-label">Message</label>
                  <textarea id="message" required rows={6} maxLength={5000} className="field resize-y" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
                </div>
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="website">Leave this empty</label>
                  <input id="website" type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
                </div>
                {failed && <p role="alert" className="notice bad">Your message wasn&apos;t sent. Check your email address and connection, then try again.</p>}
                <button type="submit" disabled={sending} className="btn btn-primary">{sending ? "Sending…" : "Send message"}</button>
              </form>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
