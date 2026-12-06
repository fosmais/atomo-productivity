// Supabase Auth returns English, technical messages. Users get one clear Portuguese sentence.
const rules: Array<[RegExp, string]> = [
  [/captcha/i, "Confirme a verificação “Não sou um robô” e tente de novo."],
  [/already-seen-response/i, "Essa verificação de segurança expirou. Marque “Não sou um robô” de novo e tente outra vez."],
  [/invalid login credentials|invalid_credentials/i, "E-mail ou senha incorretos. Confira e tente de novo."],
  [/email not confirmed|email_not_confirmed/i, "Confirme seu e-mail antes de entrar. Procure a mensagem da MYRYRA na caixa de entrada ou no spam."],
  [/user already registered|already been registered|user_already_exists/i, "Já existe uma conta com esse e-mail. Use “Entrar” ou “Esqueci minha senha”."],
  [/email rate limit|over_email_send_rate_limit/i, "Você pediu vários e-mails em pouco tempo. Aguarde alguns minutos e confira sua caixa de entrada e o spam."],
  [/password should be at least|weak_password/i, "Senha muito curta ou fraca. Use mais caracteres, misturando letras e números."],
  [/unable to validate email|invalid.*email|email_address_invalid/i, "Esse e-mail não parece válido. Confira e tente de novo."],
  [/rate limit|too many requests|over_request_rate_limit/i, "Muitas tentativas seguidas. Aguarde um minuto e tente de novo."],
  [/invalid totp|invalid mfa|mfa_verification_failed|code.*(invalid|expired)/i, "Código inválido ou expirado. Gere um novo no aplicativo autenticador."],
  [/failed to fetch|network/i, "Sem conexão com o servidor. Verifique sua internet e tente de novo."],
];

export function friendlyAuthError(raw: string | null | undefined, fallback = "Não foi possível concluir agora. Tente novamente em instantes."): string {
  const text = (raw ?? "").trim();
  if (!text) return fallback;
  for (const [pattern, message] of rules) if (pattern.test(text)) return message;
  // Already Portuguese (our own messages): keep it; otherwise never show raw English.
  return /[ãçéêíóôúà]|não|você/i.test(text) ? text : fallback;
}
