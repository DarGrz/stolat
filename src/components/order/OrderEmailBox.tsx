"use client";

import { useState } from "react";

/**
 * The address the film goes to, on the order page, with "Zły adres? Popraw". After a bounce the
 * form is open with a warning. A delivered song is sent again to the corrected address.
 */
export function OrderEmailBox({ token, email: initial, delivered, bounced }: { token: string; email: string; delivered: boolean; bounced: boolean }) {
  const [email, setEmail] = useState(initial);
  const [open, setOpen] = useState(bounced);
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [warn, setWarn] = useState(bounced);

  async function save(address: string) {
    setBusy(true); setError(""); setSuggestion(null);
    try {
      const res = await fetch(`/api/orders/${token}/email`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: address }) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; email?: string; resent?: boolean; error?: string; suggestion?: string };
      if (!res.ok || !data.ok) { setError(data.error ?? "Nie udało się zmienić adresu."); setSuggestion(data.suggestion ?? null); return; }
      setEmail(data.email ?? address); setOpen(false); setWarn(false);
      setDone(data.resent ? "Zapisane. Wysłaliśmy teledysk na nowy adres." : delivered ? "Zapisane." : "Zapisane. Teledysk przyjdzie na nowy adres.");
    } catch {
      setError("Brak połączenia. Spróbuj jeszcze raz.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`rounded-2xl border px-4 py-3 text-sm ${warn ? "border-[#d9a0a0] bg-[#fff1f0]" : "border-[#e8d4c6] bg-[#fffaf5]"}`}>
      {warn && <p className="mb-2 font-bold text-[#9b1c1c]">Nie udało się dostarczyć wiadomości na adres {email}. Popraw adres, a wyślemy teledysk jeszcze raz.</p>}
      {!open ? (
        <p className="text-[#6a5459]">
          {delivered ? "Teledysk wysłaliśmy na:" : "Teledysk wyślemy na:"} <strong className="break-all text-[#38282a]">{email}</strong>{" "}
          <button type="button" onClick={() => { setOpen(true); setDone(""); setValue(email); }} className="font-bold text-[#74162d] underline underline-offset-2">Zły adres? Popraw</button>
        </p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void save(value); }} className="space-y-2">
          <label className="block font-semibold text-[#38282a]" htmlFor="order-email">Poprawny adres e-mail</label>
          <div className="flex flex-wrap gap-2">
            <input id="order-email" type="email" required autoComplete="email" value={value} onChange={(e) => setValue(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-[#e8d4c6] bg-white px-3 py-2 text-[#38282a]" />
            <button type="submit" disabled={busy} className="rounded-full bg-[#74162d] px-5 py-2 font-bold text-white hover:bg-[#66102a] disabled:opacity-60">{busy ? "Zapisuję…" : "Zapisz"}</button>
            {!warn && <button type="button" onClick={() => { setOpen(false); setError(""); }} className="px-2 text-[#6a5459] underline">Anuluj</button>}
          </div>
          {error && <p className="text-[#9b1c1c]">{error}{suggestion && <> <button type="button" onClick={() => { setValue(suggestion); void save(suggestion); }} className="font-bold underline">Tak, popraw</button></>}</p>}
        </form>
      )}
      {done && <p className="mt-1 font-semibold text-[#1d6b3a]">{done}</p>}
    </div>
  );
}
