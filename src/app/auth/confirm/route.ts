import { readDealDraft } from "@/lib/deals/draft";
import { type EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { firstDreamHref } from "@/lib/dreams/first-dream";
import { houseStart } from "@/lib/household/start";

const emailOtpTypes: EmailOtpType[] = [
  "email",
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
];

function isEmailOtpType(value: string): value is EmailOtpType {
  return emailOtpTypes.some((emailOtpType) => emailOtpType === value);
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  // The sign-up e-mail goes through Supabase's own address, which confirms the account and comes back here with
  // "?code=" (or "?error=" when the link was already used). Only "token_hash" used to be read, so every person who
  // confirmed by e-mail was told that it had failed.
  const code = url.searchParams.get("code");
  const type = url.searchParams.get("type") ?? (code ? "signup" : null);
  if (!code && !tokenHash && !url.searchParams.get("error")) {
    // A new link asked on the login page returns after "#", which only the browser sees: that page reads it.
    return NextResponse.redirect(new URL("/login?confirm=check", url.origin));
  }

  if (
    (!code && !tokenHash) ||
    !type ||
    !isEmailOtpType(type)
  ) {
    return NextResponse.redirect(
      new URL("/login?error=confirm", url.origin)
    );
  }

  const response = NextResponse.redirect(new URL(type === "recovery" ? "/auth/reset-password" : "/hoje", url.origin));
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items) => items.forEach(({ name, value, options }) => {
        request.cookies.set(name, value);
        response.cookies.set(name, value, options);
      }),
    },
  });

  const { data, error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type });

  if (error && code) {
    // Opened in another browser or app: the e-mail is already confirmed, only the automatic sign-in isn't possible.
    return NextResponse.redirect(new URL("/login?confirm=done", url.origin));
  }
  if (error) {
    return NextResponse.redirect(
      new URL("/login?error=confirm", url.origin)
    );
  }

  // A combinado written before the account goes first: the person came to send it to a group.
  if (type !== "recovery" && readDealDraft(data.user?.user_metadata?.pending_deal)) {
    response.headers.set("Location", new URL("/combinado", url.origin).toString());
    return response;
  }

  // The person created the account to use the Casa or to accept an invite: go there, once.
  const house = type === "signup" || type === "email" ? houseStart(data.user?.user_metadata?.house_start) : null;
  if (house) {
    response.headers.set("Location", new URL(house, url.origin).toString());
    await supabase.auth.updateUser({ data: { house_start: null } }).catch(() => undefined);
    return response;
  }

  // Primeiro sonho no cadastro: confirming a new account opens the planner with the dream
  // chosen on the sign-up form, so the MIKA starts the plan right away.
  const dreamHref = type === "signup" || type === "email" ? firstDreamHref(data.user?.user_metadata?.first_dream) : null;
  if (dreamHref && data.user) {
    // Only a brand-new account (no journey yet); later e-mail logins keep landing on Você.
    const { count, error: countError } = await supabase.from("myryra_journeys").select("id", { count: "exact", head: true }).eq("owner_id", data.user.id).neq("status", "archived");
    if (!countError && (count ?? 0) === 0) response.headers.set("Location", new URL(dreamHref, url.origin).toString());
  }

  return response;
}