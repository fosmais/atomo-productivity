import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  if (!code && !tokenHash) {
    // The link's session comes after "#", which only the browser sees (and keeps through this redirect).
    // Without it, the page itself says that the link is no longer valid.
    return NextResponse.redirect(new URL(url.searchParams.get("error") ? "/login?error=recovery" : "/auth/reset-password", url.origin));
  }

  const response = NextResponse.redirect(new URL("/auth/reset-password", url.origin));
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items) => items.forEach(({ name, value, options }) => {
        request.cookies.set(name, value);
        response.cookies.set(name, value, options);
      }),
    },
  });
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: "recovery" });

  if (error) {
    return NextResponse.redirect(new URL("/login?error=recovery", url.origin));
  }

  return response;
}
