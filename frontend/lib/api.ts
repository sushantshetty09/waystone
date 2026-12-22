import { supabase } from "@/lib/supabase";

const getApiBase = () => {
  return process.env.NEXT_PUBLIC_API_URL || "/api";
};

/** Staff requests carry their sign-in token. Public requests send none. */
async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readError(res: Response): Promise<string> {
  const fallback = "Something went wrong. Please try again.";
  try {
    const body = await res.json();
    if (Array.isArray(body.detail)) return "Please check the form and try again.";
    return body.detail || body.message || fallback;
  } catch {
    return fallback;
  }
}

export async function apiGet<T>(endpoint: string): Promise<T> {
  const res = await fetch(`${getApiBase()}${endpoint}`, { headers: await authHeaders() });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function apiPost<T>(endpoint: string, body?: unknown): Promise<T> {
  const res = await fetch(`${getApiBase()}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}
