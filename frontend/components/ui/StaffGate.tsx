"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type GateState = "checking" | "allowed" | "denied";

/** Shows its children only to signed-in staff. The API checks the same thing on every request. */
export default function StaffGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<GateState>("checking");

  useEffect(() => {
    const loginUrl = `/login?next=${encodeURIComponent(pathname)}`;
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace(loginUrl);
        return;
      }
      setState(data.session.user.app_metadata?.role === "staff" ? "allowed" : "denied");
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace(loginUrl);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router, pathname]);

  if (state === "allowed") return <>{children}</>;
  if (state === "denied") {
    return (
      <div className="loading-state">
        <div className="max-w-sm px-6 text-center">
          <h1 className="title !text-3xl">Staff only</h1>
          <p className="mt-3">This account does not have access to the control tower.</p>
        </div>
      </div>
    );
  }
  return <div className="loading-state">Checking sign-in…</div>;
}
