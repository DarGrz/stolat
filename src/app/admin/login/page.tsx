"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // The hour-long session ran out: renew it with the refresh cookie before asking for the password.
  useEffect(() => {
    void fetch("/api/admin/refresh", { method: "POST" })
      .then((res) => { if (res.ok) { router.replace("/admin"); router.refresh(); } })
      .catch(() => undefined);
  }, [router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || "Błąd logowania.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="admin-card w-full max-w-md rounded-2xl p-6 sm:p-8">
        <div className="text-center mb-6">
          <p className="admin-accent text-sm font-bold uppercase tracking-widest">
            StoLatCi.pl Admin
          </p>
          <h1 className="text-3xl font-bold mt-1">
            Logowanie do panelu
          </h1>
          <p className="admin-muted text-sm mt-2">
            Zaloguj się kontem administratora Supabase Auth
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-bold">
            Adres e-mail
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@stolatci.pl"
              className="admin-field mt-1.5 w-full px-3.5 py-2.5 text-base font-normal"
            />
          </label>

          <label className="block text-sm font-bold">
            Hasło
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="admin-field mt-1.5 w-full px-3.5 py-2.5 text-base font-normal"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="admin-primary w-full py-3 px-5"
          >
            {loading ? "Logowanie…" : "Zaloguj się"}
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link href="/" className="admin-accent text-sm underline underline-offset-4">
            ← Wróć na stronę główną
          </Link>
        </div>
      </div>
    </div>
  );
}
