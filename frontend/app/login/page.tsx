"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Logo from "@/components/ui/Logo";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  // Only allow redirects to pages on this site
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace(target);
    });
  }, [router, target]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (authError) {
      setError("Email or password is not right.");
      return;
    }
    router.replace(target);
  }

  return (
    <main className="wrap flex min-h-dvh flex-col justify-center py-16">
      <Logo />
      <h1 className="title mt-10">Staff sign in</h1>
      <p className="lede mt-4">For dispatch. Drivers do not need to sign in; they use the link they were sent.</p>
      <form onSubmit={handleSubmit} className="mt-8 grid max-w-sm gap-5">
        <label className="grid gap-2">
          <span className="field-label">Email</span>
          <input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="grid gap-2">
          <span className="field-label">Password</span>
          <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p role="alert" className="notice bad">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary">{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
