"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { friendlyAuthError } from "@/lib/auth/auth-errors";
import { createClient } from "@/lib/supabase/client";
import { readRecoveryHash } from "@/lib/auth/password-link";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [factorId, setFactorId] = useState("");
  const [factorCode, setFactorCode] = useState("");
  const [factors, setFactors] = useState<{ id: string; name: string }[]>([]);

  const [checking, setChecking] = useState(true);
  const started = useRef(false);
  const badLink = "Link inválido ou expirado. Volte ao login e peça outro em “Esqueci minha senha”.";

  // The e-mail link opens here in any browser, with the session after "#". Take it, and clear the address bar at once.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const found = readRecoveryHash(window.location.hash);
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    void (async () => {
      try {
        if (found.kind === "error") { setError(badLink); return; }
        const supabase = createClient();
        if (found.kind === "session") {
          const { error: sessionError } = await supabase.auth.setSession({ access_token: found.accessToken, refresh_token: found.refreshToken });
          if (sessionError) setError(badLink);
          return;
        }
        const { data } = await supabase.auth.getUser();
        if (!data.user) setError(badLink);
      } catch { setError(badLink); } finally { setChecking(false); }
    })();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) void save();
  }

  async function save() {
    if (password.length < 12) { setError("Use uma senha com pelo menos 12 caracteres."); return; }
    if (password !== confirm) { setError("As senhas não coincidem."); return; }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error(badLink);
      const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error) throw new Error("Não foi possível verificar a segurança da sessão.");
      if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
        const available = await supabase.auth.mfa.listFactors();
        if (available.error) throw available.error;
        const verified = available.data.totp.filter((factor) => factor.status === "verified");
        setFactors(verified.map((factor) => ({ id: factor.id, name: factor.friendly_name || "Autenticador" })));
        setFactorId((current) => verified.some((factor) => factor.id === current) ? current : verified[0]?.id ?? "");
        setMessage("Falta só confirmar que é você: digite abaixo o código do seu autenticador. A senha é salva em seguida.");
        return;
      }
      const result = await supabase.auth.updateUser({ password });
      if (result.error) throw result.error;
      await supabase.auth.signOut();
      setPassword("");
      setConfirm("");
      setFactors([]);
      setFactorId("");
      setFactorCode("");
      setMessage("Senha atualizada. Agora entre com seu e-mail e a nova senha, no app ou no site.");
    } catch (err) {
      setError(friendlyAuthError(err instanceof Error ? err.message : "", "Não foi possível atualizar a senha. Tente de novo."));
    } finally {
      setBusy(false);
    }
  }

  async function verifyFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !factorId || !/^\d{6}$/.test(factorCode)) return;
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;
      const result = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code: factorCode });
      if (result.error) throw result.error;
      setFactorCode("");
      setFactors([]);
      setFactorId("");
      // Saves right away: asking for a second tap here left people believing the password was already set.
      await save();
    } catch (err) {
      setFactorCode("");
      setError(friendlyAuthError(err instanceof Error ? err.message : "", "Código inválido. Tente de novo."));
    } finally {
      setBusy(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#090716] px-4 text-white">
    <section className="w-full max-w-md rounded-3xl border border-violet-500/30 bg-slate-950 p-7">
      <h1 className="text-2xl font-bold">MYRYRA · Nova senha</h1>
      <p className="mt-2 text-sm text-slate-300">Escolha uma senha com pelo menos 12 caracteres. Quem criou a conta com o Google também pode ter uma senha: a conta e os dados continuam os mesmos.</p>
      {!message.startsWith("Senha atualizada.") && <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm">Nova senha<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3" /></label>
        <label className="block text-sm">Confirmar nova senha<input type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={e => setConfirm(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3" /></label>
        <button type="submit" disabled={busy || checking} className="w-full rounded-lg bg-violet-600 p-3 font-semibold disabled:opacity-50">{checking ? "Conferindo o link..." : busy ? "Atualizando..." : "Salvar nova senha"}</button>
      </form>}
      {factors.length > 0 && <form onSubmit={verifyFactor} className="mt-5 space-y-3 rounded-xl border border-violet-500/30 p-4">
        <p className="text-sm text-slate-200">Código de 6 dígitos do seu aplicativo autenticador</p>
        {factors.length > 1 && <select aria-label="Selecionar autenticador" value={factorId} onChange={e => setFactorId(e.target.value)} className="w-full rounded-lg bg-slate-900 p-3">{factors.map(factor => <option key={factor.id} value={factor.id}>{factor.name}</option>)}</select>}
        <input aria-label="Código do autenticador" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={factorCode} onChange={e => setFactorCode(e.target.value.replace(/\D/g, "").slice(0, 6))} className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3" />
        <button type="submit" disabled={busy || factorCode.length !== 6} className="w-full rounded-lg bg-violet-600 p-3 disabled:opacity-50">Confirmar e salvar a senha</button>
      </form>}
      {error && <p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>}
      {message && <p role="status" className="mt-4 text-sm text-emerald-300">{message}</p>}
      <button type="button" onClick={() => router.push("/login")} className="mt-5 text-sm text-violet-300">Voltar ao login</button>
    </section>
  </main>;
}
