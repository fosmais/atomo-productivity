"use client";

import { isNativeAndroidShell } from "@/lib/android-app";
import { LanguageSwitch, T, useT } from "@/components/i18n";
import { isInAppBrowser } from "@/lib/auth/in-app-browser";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { peekDealDraft, type DealDraft } from "@/lib/deals/draft";
import { HOME_PATH, safeReturnPath } from "@/lib/auth/safe-return";
import { houseStart } from "@/lib/household/start";
import { friendlyAuthError } from "@/lib/auth/auth-errors";
import { sendPasswordLink } from "@/lib/auth/password-link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import MykaLoginScene from "./myka-login-scene";
import MikaHelpDesk from "@/components/mika-help-desk";
import TurnstileCaptcha from "./turnstile-captcha";
import HcaptchaCaptcha from "./hcaptcha-captcha";
import { DREAMS } from "@/lib/dreams/catalog";
import { FIRST_DREAM_KEY, dreamFromReturnPath, firstDreamHref, normalizeFirstDream } from "@/lib/dreams/first-dream";

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  const googleEnabled = process.env.NEXT_PUBLIC_MYRYRA_GOOGLE_LOGIN_ENABLED === "true";
  const [returnTo, setReturnTo] = useState(HOME_PATH);
  const hcaptchaEnabled = Boolean(process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY);
  const captchaEnabled = hcaptchaEnabled || Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const passwordMin = captchaEnabled ? 6 : 12;
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [inApp, setInApp] = useState(false);
  // Shows "send the confirmation link again" when the person's link failed or the account isn't confirmed yet.
  const [needsConfirm, setNeedsConfirm] = useState(false);
  // Inside the MYRYRA Android app Google blocks its sign-in, so only e-mail and password are offered.
  const [nativeApp, setNativeApp] = useState(false);
  useEffect(() => { queueMicrotask(() => setNativeApp(isNativeAndroidShell())); }, []);
  const [isError, setIsError] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaFactors, setMfaFactors] = useState<{ id: string; name: string }[]>([]);
  // Primeiro sonho no cadastro: a catalog slug, "other" (own words) or "" (decide later).
  const [dreamChoice, setDreamChoice] = useState("");
  const firstDream = normalizeFirstDream(dreamChoice);
  // A combinado written before the account: shown here, and it travels with e-mail sign-ups.
  const [deal, setDeal] = useState<DealDraft | null>(null);
  const keepFirstDream = () => { try { if (firstDream) localStorage.setItem(FIRST_DREAM_KEY, firstDream); } catch { /* storage unavailable */ } };

  useEffect(() => {
    let active = true;
    // Keep Preview on its own hostname for isolated email/password homologation.
    // Google OAuth remains canonicalized separately until Preview redirect URIs are configured.
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get("error");
    const requestedReturn = params.get("next");
    const referral = params.get("ref");
    if (referral && /^[A-Za-z2-9]{8}$/.test(referral)) { try { localStorage.setItem("myryra_ref", referral.toUpperCase()); } catch { /* storage unavailable */ } }
    queueMicrotask(() => {
      setInApp(isInAppBrowser(navigator.userAgent));
      if (!active) return;
      if (params.get("mode") === "signup") setMode("signup");
      if (params.get("session") === "expired") { setIsError(false); setMessage("Sua sessão expirou. Entre novamente para continuar com segurança."); }
      const safe = safeReturnPath(requestedReturn);
      if (safe) setReturnTo(safe);
      if (safe === "/combinado") setDeal(peekDealDraft());
      const landingDream = dreamFromReturnPath(safe);
      if (landingDream) setDreamChoice(landingDream);
      if (params.get("mfa") === "required") { setMessage("Acesso Google concluído. Aguarde a verificação do autenticador para finalizar o login."); setIsError(false); }
      if (errorCode === "recovery") {
        setIsError(true);
        setMessage("O link de recuperação é inválido ou expirou. Solicite um novo e-mail.");
      } else if (errorCode === "oauth") {
        setIsError(true);
        setMessage(isInAppBrowser(navigator.userAgent)
          ? "O acesso com Google não concluiu dentro deste aplicativo. Abra myryra.com no Safari ou no Chrome, ou entre com e-mail e senha."
          : "Não foi possível concluir o acesso com Google. Toque em \"Continuar com Google\" de novo; se repetir, entre com e-mail e senha.");
      } else if (errorCode === "confirm") {
        setIsError(true);
        setNeedsConfirm(true);
        setMessage("Este link já foi usado ou venceu. Se você já tocou nele antes, sua conta deve estar confirmada: entre com e-mail e senha.");
      }
      const confirm = params.get("confirm");
      if (confirm === "done" || confirm === "check") {
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const ok = confirm === "done" || (Boolean(hash.get("access_token")) && !hash.get("error"));
        // Never leave the session of the link in the address bar.
        window.history.replaceState(null, "", "/login");
        setIsError(!ok);
        setNeedsConfirm(!ok);
        setMessage(ok
          ? "✅ E-mail confirmado! Agora entre com seu e-mail e senha."
          : "Este link já foi usado ou venceu. Se você já tocou nele antes, sua conta deve estar confirmada: entre com e-mail e senha.");
      }
    });
    async function resumeMfa() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || !active) return;
        const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assurance.error || !active) return;
        if (assurance.data.currentLevel === "aal2" || assurance.data.nextLevel === "aal1") {
          router.replace(safeReturnPath(requestedReturn) ?? HOME_PATH);
          router.refresh();
          return;
        }
        if (assurance.data.nextLevel === "aal2") {
          const factors = await supabase.auth.mfa.listFactors();
          if (factors.error || !active) return;
          const factor = factors.data.totp.find(item => item.status === "verified");
          if (factor) { setMessage("Confirme o código de seis dígitos do autenticador para continuar."); setIsError(false); setMfaFactors(factors.data.totp.filter(item => item.status === "verified").map(item => ({ id: item.id, name: item.friendly_name || "Autenticador" }))); setMfaFactorId(factor.id); }
        }
      } catch {
        // The regular sign-in form remains available when session restoration fails.
      }
    }
    void resumeMfa();
    return () => { active = false; };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setMessage("");
    setIsError(false);

    try {
      const supabase = createClient();

      if (mode === "signup") {
        if (password.length < passwordMin) {
          throw new Error(`Para criar sua conta, use uma senha com pelo menos ${passwordMin} caracteres.`);
        }
        if (captchaEnabled && !captchaToken) throw new Error("Conclua a verificação antirobô.");
        keepFirstDream();
        const house = houseStart(returnTo);
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: "https://www.myryra.com/auth/confirm",
            // The dream travels with the account, so the confirmation link (on any device) opens the plan.
            ...(firstDream || deal || house ? { data: { ...(firstDream ? { first_dream: firstDream } : {}), ...(deal ? { pending_deal: deal } : {}), ...(house ? { house_start: house } : {}) } } : {}),
            ...(captchaEnabled ? { captchaToken } : {}),
          },
        });

        if (error) throw error;

        if (data.session) {
          // When email confirmation is disabled, Supabase signs the user in immediately.
          router.replace(deal ? "/combinado" : house ?? firstDreamHref(firstDream) ?? HOME_PATH);
          router.refresh();
          return;
        }

        setPassword("");
        setMessage(firstDream
          ? "Solicitação recebida! Se o endereço estiver apto para cadastro, enviaremos um link de confirmação. Ao confirmar, a MIKA já começa o plano do seu sonho. Confira a caixa de entrada e o spam."
          : "Solicitação recebida! Se o endereço estiver apto para cadastro, enviaremos um link de confirmação. Confira sua caixa de entrada e a pasta de spam."
        );
      } else {
        if (captchaEnabled && !captchaToken) throw new Error("Conclua a verificação antirobô.");
        const { data: signedIn, error } = await supabase.auth.signInWithPassword({
          email,
          password,
          options: captchaEnabled ? { captchaToken } : undefined,
        });

        if (error) throw error;

        const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assurance.error) throw assurance.error;
        if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
          const factors = await supabase.auth.mfa.listFactors();
          if (factors.error) throw factors.error;
          const factor = factors.data.totp.find((item) => item.status === "verified");
          if (!factor) throw new Error("Segundo fator não disponível. Entre em contato com o suporte.");
          setMfaFactors(factors.data.totp.filter(item => item.status === "verified").map(item => ({ id: item.id, name: item.friendly_name || "Autenticador" })));
          setMfaFactorId(factor.id);
          setPassword("");
          return;
        }
        // Confirmed the e-mail in another browser: the first sign-in still goes to the Casa the person came for.
        const house = houseStart(signedIn.user?.user_metadata?.house_start);
        if (house) await supabase.auth.updateUser({ data: { house_start: null } }).catch(() => undefined);
        router.push(returnTo === HOME_PATH && house ? house : returnTo);
        router.refresh();
      }
    } catch (error) {
      setIsError(true);
      const raw = error instanceof Error ? error.message : "";
      if (/email not confirmed|email_not_confirmed/i.test(raw)) setNeedsConfirm(true);
      // Accounts created with Google have no password: say what to do instead of only "wrong password".
      setMessage(mode === "login" && googleEnabled && /invalid login credentials|invalid_credentials/i.test(raw)
        ? nativeApp
          ? "E-mail ou senha incorretos. Criou a conta com o Google? Toque em \"Receber link para criar senha\"."
          : "E-mail ou senha incorretos. Criou a conta com o Google? Use \"Continuar com Google\"."
        : friendlyAuthError(raw));
    } finally {
      if (captchaEnabled) { setCaptchaToken(""); setCaptchaReset((n) => n + 1); }
      setLoading(false);
    }
  }

  async function signInWithGoogle() {
    if (loading || process.env.NEXT_PUBLIC_MYRYRA_GOOGLE_LOGIN_ENABLED !== "true") return;
    if (window.location.hostname.endsWith(".vercel.app")) {
      window.location.replace("https://www.myryra.com/login");
      return;
    }
    setLoading(true);
    setMessage("");
    setIsError(false);
    try {
      // New Google accounts: a catalog dream goes in ?next (allowlisted); own words wait in localStorage for Você.
      let next = returnTo;
      if (mode === "signup" && firstDream) {
        keepFirstDream();
        const href = firstDreamHref(firstDream);
        if (next === HOME_PATH && href && safeReturnPath(href)) next = href;
      }
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `https://www.myryra.com/auth/oauth-callback${next !== HOME_PATH ? `?next=${encodeURIComponent(next)}` : ""}` },
      });
      if (error) throw error;
    } catch {
      setIsError(true);
      setMessage("Não foi possível iniciar o acesso com Google. Tente novamente.");
      setLoading(false);
    }
  }

  // From the app's "create a password" box: once the robot check is done, the link goes out without another tap.
  const linkWhenVerified = useRef(false);
  const receiveCaptcha = (token: string) => {
    setCaptchaToken(token);
    if (token && linkWhenVerified.current) { linkWhenVerified.current = false; void requestPasswordReset(token); }
  };

  async function requestPasswordReset(token = captchaToken, fromBox = false) {
    if (loading) return;
    if (!email.trim()) {
      setIsError(true);
      setMessage(fromBox ? "Escreva seu e-mail do Google no campo E-mail e toque de novo em \"Receber link para criar senha\"." : "Informe seu e-mail acima para receber o link de recuperação.");
      document.getElementById("email")?.focus();
      return;
    }
    setLoading(true);
    setMessage("");
    setIsError(false);
    try {
      if (captchaEnabled && !token && fromBox) {
        linkWhenVerified.current = true;
        setMessage("Agora marque a verificação \"Sou humano\" abaixo. O link é enviado em seguida.");
        setLoading(false);
        requestAnimationFrame(() => document.getElementById("login-captcha")?.scrollIntoView({ block: "center", behavior: "smooth" }));
        return;
      }
      if (captchaEnabled && !token) {
        // The check sits below the password field: explain and take the person there instead of a generic failure.
        setIsError(true);
        setMessage("Para receber o link, marque a verificação \"Não sou um robô\" abaixo e toque de novo em \"Esqueci minha senha\".");
        setLoading(false);
        requestAnimationFrame(() => document.getElementById("login-captcha")?.scrollIntoView({ block: "center", behavior: "smooth" }));
        return;
      }
      await sendPasswordLink(email.trim(), captchaEnabled ? token : undefined);
      setMessage("Se este e-mail estiver cadastrado, você receberá em instantes um link para criar uma nova senha. Confira também o spam.");
    } catch (error) {
      setIsError(true);
      const raw = error instanceof Error ? error.message : "";
      setMessage(/rate limit|security purposes|seconds/i.test(raw)
        ? "Um link já foi pedido há pouco. Aguarde um minuto e tente de novo — e confira sua caixa de entrada e o spam."
        : /captcha/i.test(raw)
          ? "A verificação \"Não sou um robô\" expirou. Marque de novo e toque em \"Esqueci minha senha\"."
          : "Não foi possível solicitar a recuperação. Tente novamente em instantes.");
    } finally {
      if (captchaEnabled) { setCaptchaToken(""); setCaptchaReset((n) => n + 1); }
      setLoading(false);
    }
  }

  async function resendConfirmation() {
    if (loading) return;
    const goToCheck = () => requestAnimationFrame(() => document.getElementById("login-captcha")?.scrollIntoView({ block: "center", behavior: "smooth" }));
    if (!email.trim()) {
      setIsError(true);
      setMessage("Escreva seu e-mail no campo E-mail e toque de novo em \"Enviar novo link de confirmação\".");
      document.getElementById("email")?.focus();
      return;
    }
    if (captchaEnabled && !captchaToken) {
      setIsError(true);
      setMessage("Marque a verificação \"Não sou um robô\" e toque de novo em \"Enviar novo link de confirmação\".");
      goToCheck();
      return;
    }
    setLoading(true);
    setMessage("");
    setIsError(false);
    try {
      const { error } = await createClient().auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: "https://www.myryra.com/auth/confirm", ...(captchaEnabled ? { captchaToken } : {}) },
      });
      if (error) throw error;
      setNeedsConfirm(false);
      setMessage("Se esta conta ainda precisar de confirmação, um novo link chega em instantes. Confira também o spam. Use sempre o e-mail mais recente.");
    } catch (error) {
      setIsError(true);
      const raw = error instanceof Error ? error.message : "";
      setMessage(/security purposes|seconds/i.test(raw) ? "Um link já foi pedido há pouco. Aguarde um minuto e tente de novo — e confira sua caixa de entrada e o spam." : friendlyAuthError(raw));
    } finally {
      if (captchaEnabled) { setCaptchaToken(""); setCaptchaReset((n) => n + 1); }
      setLoading(false);
    }
  }

  async function verifyMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !/^\d{6}$/.test(mfaCode)) return;
    setLoading(true);
    setMessage("");
    setIsError(false);
    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (challenge.error) throw challenge.error;
      const result = await supabase.auth.mfa.verify({
        factorId: mfaFactorId, challengeId: challenge.data.id, code: mfaCode,
      });
      if (result.error) throw result.error;
      setMfaCode("");
      router.push(returnTo);
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(friendlyAuthError(error instanceof Error ? error.message : "", "Código inválido. Tente de novo."));
    } finally {
      setLoading(false);
    }
  }

  const isSignup = mode === "signup";
  const switchMode = (next: "login" | "signup") => {
    if (next === mode) return;
    linkWhenVerified.current = false;
    setMode(next); setMessage(""); setIsError(false);
  };
  const inputClass = "h-12 w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 text-base text-white placeholder:text-slate-500 outline-none transition focus:border-violet-400 focus:bg-white/[0.06] focus:ring-4 focus:ring-violet-500/20 disabled:opacity-50";

  return (
    <main className="relative isolate min-h-dvh overflow-x-hidden bg-[#08061a] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" style={{ background: "radial-gradient(60rem 40rem at 15% -10%, rgba(124,58,237,.35), transparent 60%), radial-gradient(50rem 35rem at 110% 110%, rgba(217,70,239,.18), transparent 60%), #08061a" }} />
      <div className="mx-auto grid min-h-dvh w-full max-w-6xl lg:grid-cols-2 lg:gap-12 lg:px-8">
        {/* Desktop: value proposition */}
        <aside className="hidden items-center lg:flex"><MykaLoginScene /></aside>

        {/* Auth column */}
        <section className="flex min-w-0 flex-col px-5 pb-28 pt-5 sm:px-8 lg:justify-center lg:px-0 lg:pb-10">
          <header className="mx-auto flex w-full max-w-[440px] items-center justify-between">
            <Link href="/" aria-label={t("Voltar para a página inicial da MYRYRA")} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-violet-400/60 hover:bg-violet-500/10 hover:text-white">
              <span aria-hidden="true">←</span><T>{"Voltar ao início"}</T>
            </Link>
            {/* Language switch sits in the header row so it never covers other buttons on small screens. */}
            <div className="flex items-center gap-2">
              <Link href="/#como-funciona" className="hidden rounded-full border border-violet-400/40 px-3 py-1.5 text-sm font-medium text-violet-200 hover:bg-violet-500/10 hover:text-white sm:inline-flex lg:hidden"><T>{"Como funciona"}</T></Link>
              <LanguageSwitch />
            </div>
          </header>

          <div className="mx-auto mt-6 w-full max-w-[440px] lg:mt-8 lg:rounded-3xl lg:border lg:border-white/10 lg:bg-white/[0.03] lg:p-8 lg:shadow-2xl lg:shadow-black/40 lg:backdrop-blur">
            {/* Greeting from MIKA (mobile only — desktop shows her in the side panel) */}
            <div className="flex items-center gap-3 lg:hidden">
              <img src="/myka-transparente.png" alt={t("MIKA, assistente da MYRYRA")} className="h-14 w-14 shrink-0 rounded-full bg-violet-500/15 object-contain p-1 ring-1 ring-violet-400/40" />
              <p className="rounded-2xl rounded-tl-sm bg-white/[0.06] px-3 py-2 text-sm text-violet-100">
                {mfaFactorId ? "Falta só confirmar que é você." : isSignup ? "Bora criar sua conta? Leva 1 minuto." : "Que bom te ver de novo!"}
              </p>
            </div>
            <h1 className="mt-5 text-[1.75rem] lg:mt-0 font-bold leading-tight tracking-tight">
              {mfaFactorId ? "Verificação em duas etapas" : isSignup ? "Crie sua conta grátis" : "Entre na sua conta"}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {mfaFactorId ? "Digite o código de 6 dígitos do seu aplicativo autenticador." : isSignup ? "Plano Free · R$ 0 · sem cartão de crédito." : "Continue sua jornada de onde parou."}
            </p>

            {!mfaFactorId && (
              <div role="tablist" aria-label={t("Entrar ou criar conta")} className="mt-6 grid grid-cols-2 rounded-xl bg-white/[0.05] p-1 text-sm font-semibold">
                {(["login", "signup"] as const).map(tab => (
                  <button key={tab} type="button" role="tab" aria-selected={mode === tab} disabled={loading} onClick={() => switchMode(tab)}
                    className={`h-10 rounded-lg transition ${mode === tab ? "bg-violet-600 text-white shadow" : "text-slate-300 hover:text-white"}`}>
                    <T>{tab === "login" ? "Entrar" : "Criar conta"}</T>
                  </button>
                ))}
              </div>
            )}

            {/* The dream question lives on Você after sign-up (short sign-up form). A dream picked on a
                "Sonhos do Brasil" page still travels with the account, shown here as one line. */}
            {!mfaFactorId && isSignup && dreamChoice && (() => {
              const picked = DREAMS.find(d => d.slug === dreamChoice);
              return picked ? (
                <p className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-orange-300/30 bg-orange-400/[0.07] px-3 py-2 text-sm text-orange-50">
                  <span className="min-w-0"><T>{"Seu sonho"}</T>: {picked.emoji} {t(picked.label)}</span>
                  <button type="button" disabled={loading} onClick={() => setDreamChoice("")} className="shrink-0 text-xs text-orange-200 underline"><T>{"Trocar depois"}</T></button>
                </p>
              ) : null;
            })()}

            {!mfaFactorId && isSignup && houseStart(returnTo) && <p className="mt-5 rounded-xl border border-amber-300/30 bg-amber-400/[0.08] px-3 py-2 text-sm text-amber-50">🏠 <T>{returnTo === "/casa" ? "Depois de criar a conta, você já começa pela sua casa." : "Depois de criar a conta, você volta para o convite da casa."}</T></p>}

            {!mfaFactorId && deal && <p className="mt-5 rounded-xl border border-emerald-300/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-50">🤝 <strong>{deal.title}</strong>: <T>{"está salvo. Depois de entrar, é só mandar o link no grupo."}</T></p>}

            {!mfaFactorId && googleEnabled && !nativeApp && (
              <div className="mt-5">
                {inApp && <p role="note" className="rounded-xl border border-amber-300/40 bg-amber-400/10 p-3 text-xs text-amber-100"><T>{"Você abriu pelo WhatsApp, Instagram ou outro app. O Google pode bloquear o login aqui: toque em"}</T> <strong>⋯</strong> <T>{"e escolha"}</T> <strong><T>{"Abrir no navegador"}</T></strong> <T>{"(Safari ou Chrome), ou entre com e-mail e senha."}</T></p>}
                <button type="button" disabled={loading} onClick={() => void signInWithGoogle()} className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-white text-[15px] font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:opacity-50">
                  <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                  <T>{isSignup ? "Criar conta com Google" : "Continuar com Google"}</T>
                </button>
                <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wider text-slate-500"><span className="h-px flex-1 bg-white/10" /><T>{"ou com e-mail"}</T><span className="h-px flex-1 bg-white/10" /></div>
              </div>
            )}

            {/* In the Android app there is no Google button: people who signed up with Google create a password once. */}
            {!mfaFactorId && googleEnabled && nativeApp && !isSignup && (
              <div className="mb-5 mt-5 rounded-xl border border-violet-400/30 bg-violet-500/10 p-4 text-sm">
                <p className="font-semibold text-white"><T>{"Criou sua conta com o Google?"}</T></p>
                <p className="mt-1 text-slate-300"><T>{"No app, o acesso é com e-mail e senha. Crie uma senha uma única vez: sua conta e seus dados continuam os mesmos."}</T></p>
                <button type="button" disabled={loading} onClick={() => void requestPasswordReset(captchaToken, true)} className="mt-3 min-h-11 w-full rounded-xl border border-violet-400/50 font-semibold text-violet-100 hover:bg-violet-500/10 disabled:opacity-50"><T>{"Receber link para criar senha"}</T></button>
              </div>
            )}

            {mfaFactorId ? (
              <form onSubmit={verifyMfa} className="mt-6 space-y-4">
                {mfaFactors.length > 1 && <label className="block text-sm font-medium text-slate-200"><T>{"Autenticador"}</T><select value={mfaFactorId} disabled={loading} onChange={e => { setMfaFactorId(e.target.value); setMfaCode(""); }} className={inputClass + " mt-2"}>{mfaFactors.map((factor, index) => <option key={factor.id} value={factor.id}>{factor.name} ({index + 1})</option>)}</select></label>}
                <div>
                  <label htmlFor="mfa-code" className="mb-2 block text-sm font-medium text-slate-200"><T>{"Código de verificação"}</T></label>
                  <input id="mfa-code" type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required autoFocus placeholder="000000" value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className={inputClass + " text-center text-2xl tracking-[.5em]"} />
                </div>
                <button type="submit" disabled={loading || mfaCode.length !== 6} className="h-12 w-full rounded-xl bg-violet-600 text-[15px] font-semibold shadow-lg shadow-violet-900/40 transition hover:bg-violet-500 disabled:opacity-50"><T>{loading ? "Verificando..." : "Verificar e entrar"}</T></button>
                <button type="button" aria-label={t("Voltar para login")} onClick={async () => { await createClient().auth.signOut(); setMfaFactorId(""); setMfaFactors([]); setMfaCode(""); setMessage(""); }} className="w-full text-center text-sm text-violet-300 hover:text-white"><T>{"← Voltar para login"}</T></button>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className={`${googleEnabled && !(nativeApp && isSignup) ? "" : "mt-6 "}space-y-4`}>
                <div>
                  <label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-200"><T>{"E-mail"}</T></label>
                  <input id="email" type="email" inputMode="email" required autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="voce@email.com" value={email} onChange={(event) => setEmail(event.target.value)} disabled={loading} className={inputClass} />
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="password" className="text-sm font-medium text-slate-200"><T>{"Senha"}</T></label>
                    {!isSignup && <button type="button" disabled={loading} onClick={() => { linkWhenVerified.current = false; void requestPasswordReset(); }} className="text-sm font-medium text-violet-300 hover:text-white disabled:opacity-50"><T>{"Esqueci minha senha"}</T></button>}
                  </div>
                  <div className="relative">
                    <input id="password" type={showPassword ? "text" : "password"} required minLength={isSignup ? passwordMin : undefined} autoComplete={isSignup ? "new-password" : "current-password"} placeholder={isSignup ? t("Mínimo de {n} caracteres", { n: passwordMin }) : t("Sua senha")} value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading} className={inputClass + " pr-20"} />
                    <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? t("Ocultar senha") : t("Mostrar senha")} aria-pressed={showPassword} className="absolute inset-y-0 right-2 my-auto h-9 rounded-lg px-3 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white"><T>{showPassword ? "Ocultar" : "Mostrar"}</T></button>
                  </div>
                  {isSignup && <p className="mt-2 text-xs text-slate-400"><T>{"Enviaremos um e-mail de confirmação. Confira também o spam."}</T></p>}
                </div>

                {captchaEnabled && (
                  <div id="login-captcha" className="space-y-2">
                    <p className={`text-xs font-medium ${captchaToken ? "text-emerald-300" : "text-slate-400"}`} role="status">
                      {captchaToken ? "✓ Verificação de segurança concluída." : "Confirme que você não é um robô:"}
                    </p>
                    {hcaptchaEnabled ? <HcaptchaCaptcha onToken={receiveCaptcha} resetSignal={captchaReset} /> : <TurnstileCaptcha onToken={receiveCaptcha} />}
                  </div>
                )}

                <button type="submit" disabled={loading} className="h-12 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-[15px] font-semibold shadow-lg shadow-violet-900/40 transition hover:from-violet-500 hover:to-fuchsia-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 disabled:opacity-50">
                  {loading ? "Aguarde..." : isSignup ? "Criar conta grátis" : "Entrar"}
                </button>
              </form>
            )}

            {message && (
              <p role={isError ? "alert" : "status"} className={`mt-4 rounded-xl px-4 py-3 text-sm ${isError ? "border border-rose-400/30 bg-rose-500/10 text-rose-200" : "border border-amber-400/30 bg-amber-500/10 text-amber-100"}`}>{t(message)}</p>
            )}
            {needsConfirm && !mfaFactorId && <button type="button" disabled={loading} onClick={() => void resendConfirmation()} className="mt-3 min-h-11 w-full rounded-xl border border-violet-400/50 px-3 text-sm font-semibold text-violet-100 hover:bg-violet-500/10 disabled:opacity-50"><T>{"Enviar novo link de confirmação"}</T></button>}


            <p className="mt-6 border-t border-white/10 pt-5 text-center text-xs leading-5 text-slate-500">
              <T>{"Ao continuar, você concorda com os"}</T> <Link href="/termos" className="underline hover:text-slate-300"><T>{"Termos de Uso"}</T></Link> <T>{"e declara ter lido a"}</T> <Link href="/privacidade" className="underline hover:text-slate-300"><T>{"Política de Privacidade"}</T></Link><T>{", que explica como tratamos seus dados conforme a LGPD."}</T>
            </p>
            <ul className="mt-4 flex items-center justify-center gap-4 text-[11px] text-slate-500" aria-label={t("Segurança da conta")}>
              <li><T>{"🔒 Conexão criptografada"}</T></li><li><T>{"🛡️ Verificação em 2 etapas"}</T></li>
            </ul>
          </div>
        </section>
      </div>
      <MikaHelpDesk page="Login" onStartFree={() => { setMode("signup"); setMessage(""); setIsError(false); window.scrollTo({top:0,behavior:"smooth"}); }} />
    </main>
  );
}