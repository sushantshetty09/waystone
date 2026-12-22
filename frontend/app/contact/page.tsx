"use client";
import { useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", company: "", message: "" });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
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
                    <input id="name" type="text" autoComplete="name" required className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="email" className="field-label">Email</label>
                    <input id="email" type="email" autoComplete="email" required className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label htmlFor="company" className="field-label">Company (optional)</label>
                  <input id="company" type="text" autoComplete="organization" className="field" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="message" className="field-label">Message</label>
                  <textarea id="message" required rows={6} className="field resize-y" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-primary">Send message</button>
              </form>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
