import "server-only";

export function asaasSandboxReady() {
  return process.env.ASAAS_ENVIRONMENT === "sandbox" &&
    Boolean(process.env.ASAAS_API_KEY) &&
    Boolean(process.env.ASAAS_WEBHOOK_TOKEN);
}

export async function asaasSandboxGet(path: string): Promise<unknown> {
  const base = asaasBaseUrl();
  if (!base || !process.env.ASAAS_API_KEY || !process.env.ASAAS_WEBHOOK_TOKEN || !/^\/[a-zA-Z0-9/_-]+$/.test(path)) {
    throw new Error("Asaas não configurado.");
  }
  const response = await fetch(`${base}${path}`, {
    headers: { access_token: process.env.ASAAS_API_KEY!, accept: "application/json", "User-Agent": "MYRYRA/1.0" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Falha na consulta ao Asaas.");
  return response.json();
}

/** Server-only Sandbox write. Requires an explicit separate provisioning flag. */
export async function asaasSandboxPost(path: string, body: Record<string, unknown>): Promise<unknown> {
  if (!asaasSandboxReady() ||
      process.env.ASAAS_SANDBOX_PROVISIONING_ENABLED !== "true" ||
      !/^\/(customers|subscriptions)$/.test(path)) {
    throw new Error("Provisionamento Asaas Sandbox desabilitado.");
  }
  const response = await fetch(`https://api-sandbox.asaas.com/v3${path}`, {
    method: "POST",
    headers: {
      access_token: process.env.ASAAS_API_KEY!,
      accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": "MYRYRA/1.0",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Falha no provisionamento Asaas Sandbox.");
  return response.json();
}

/**
 * Asaas API for the checkout flow. Sandbox by default. Production is used ONLY when
 * ASAAS_ENVIRONMENT=production AND BILLING_LIVE_CHARGES_AUTHORIZED=true (explicit owner authorization).
 */
export function asaasBaseUrl(): string | null {
  if (process.env.ASAAS_ENVIRONMENT === "sandbox") return "https://api-sandbox.asaas.com/v3";
  if (process.env.ASAAS_ENVIRONMENT === "production" && process.env.BILLING_LIVE_CHARGES_AUTHORIZED === "true") return "https://api.asaas.com/v3";
  return null;
}

const ALLOWED = /^\/(customers|checkouts|checkouts\/[A-Za-z0-9-]{1,80}\/cancel|subscriptions|subscriptions\/sub_[A-Za-z0-9_-]+|subscriptions\/sub_[A-Za-z0-9_-]+\/payments|payments\/pay_[A-Za-z0-9_-]+|payments\/pay_[A-Za-z0-9_-]+\/pixQrCode)$/;

export async function asaasApi(method: "GET" | "POST" | "DELETE", path: string, body?: Record<string, unknown>): Promise<unknown> {
  const base = asaasBaseUrl();
  // Only listed paths; a query string is allowed solely for listing one customer's subscriptions (trial linking).
  const [route, query] = path.split("?", 2);
  const queryOk = query === undefined || (method === "GET" && route === "/subscriptions" && /^customer=cus_[A-Za-z0-9_-]+&limit=\d{1,3}$/.test(query));
  if (!base || !process.env.ASAAS_API_KEY || !ALLOWED.test(route) || !queryOk) throw new Error("Asaas não configurado.");
  const response = await fetch(base + path, {
    method,
    headers: { access_token: process.env.ASAAS_API_KEY, accept: "application/json", "User-Agent": "MYRYRA/1.0", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Asaas respondeu ${response.status}.`);
  return response.json();
}

/** Checkout is opened only by an explicit flag, and production additionally needs live authorization. */
export function checkoutEnabled(): boolean {
  return process.env.BILLING_CHECKOUT_ENABLED === "true" && asaasBaseUrl() !== null && Boolean(process.env.ASAAS_API_KEY) && Boolean(process.env.ASAAS_WEBHOOK_TOKEN);
}
