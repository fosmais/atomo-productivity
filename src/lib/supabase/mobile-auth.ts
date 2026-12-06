import "server-only";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";

function failure(message:string,status:number,code?:string) {
  return {
    ok:false as const,
    response:NextResponse.json(
      {error:message,...(code ? {code} : {})},
      {
        status,
        headers:{"Cache-Control":"private, no-store"}
      }
    )
  };
}

export async function authenticateMobile(request: Request, requireLegalAcceptance = true) {
  const authorization = request.headers.get("authorization") ?? "";

  const match = /^Bearer ([^\s]+)$/i.exec(authorization);

  if (!match || match[1].length>16384) {
    return failure("Autenticacao necessaria.",401,"BEARER_INVALID");
  }

  const token = match[1];

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return failure("Servico indisponivel.",503);
  }

  try {
    const supabase = createClient(url,key,{
      global:{
        headers:{Authorization:"Bearer "+token}
      },
      auth:{
        persistSession:false,
        autoRefreshToken:false,
        detectSessionInUrl:false
      }
    });

    const {data,error} = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return failure("Sessao invalida ou expirada.",401,"BEARER_SESSION_INVALID");
    }

    const assurance = await supabase.auth.mfa
      .getAuthenticatorAssuranceLevel(token);

    if (assurance.error || !assurance.data.currentLevel) {
      return failure("Verificacao indisponivel.",503,"AUTH_VERIFICATION_UNAVAILABLE");
    }

    if (
      assurance.data.nextLevel==="aal2" &&
      assurance.data.currentLevel!=="aal2"
    ) {
      return failure("Verificacao adicional necessaria.",403,"MFA_REQUIRED");
    }

    const gate = process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED;

    if (gate!=="true" && gate!=="false") {
      return failure("Configuracao indisponivel.",503);
    }

    if (gate==="true") {
      const allowed = await (requireLegalAcceptance ? hasCurrentLegalAcceptance(data.user.id, supabase, token) : true);

      if (!allowed) {
        return failure("Aceite legal necessario.",403,"LEGAL_ACCEPTANCE_REQUIRED");
      }
    }

    return {
      ok:true as const,
      user:data.user,
      supabase,
      token
    };

  } catch {
    return failure("Servico de autenticacao indisponivel.",503);
  }
}
