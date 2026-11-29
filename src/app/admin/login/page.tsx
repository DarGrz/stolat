"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    <div className="min-h-screen bg-[#081725] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#d8b06a]/40 bg-[#0b1b2b] p-7 shadow-2xl">
        <div className="text-center mb-6">
          <p className="text-xs font-bold uppercase tracking-widest text-[#d8b06a]">
            StoLatCi.pl Admin
          </p>
          <h1 className="text-2xl font-extrabold mt-1 text-[#ffe0a2]">
            Logowanie do panelu
          </h1>
          <p className="text-xs text-white/65 mt-1">
            Zaloguj się kontem administratora Supabase Auth
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-bold text-white/85">
            Adres e-mail
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@stolatci.pl"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#081725] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#d8b06a] focus:outline-none"
            />
          </label>

          <label className="block text-xs font-bold text-white/85">
            Hasło
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#081725] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#d8b06a] focus:outline-none"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-gold w-full py-3 px-5 text-sm font-extrabold disabled:opacity-60"
          >
            {loading ? "Logowanie…" : "Zaloguj się"}
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link href="/" className="text-xs text-white/60 hover:text-[#ffe0a2]">
            ← Wróć na stronę główną
          </Link>
        </div>
      </div>
    </div>
  );
}
