// Build identification shown in the app so homologation never runs the wrong version.
// Values are public (EXPO_PUBLIC_*) and must never contain secrets.

export type AppEnvironment = "production" | "homologation" | "development";

const PRODUCTION_API = "https://www.myryra.com";

export function appEnvironment(): AppEnvironment {
  const raw = (process.env.EXPO_PUBLIC_APP_ENV ?? "").trim().toLowerCase();
  if (raw === "production" || raw === "prod") return "production";
  if (raw === "homologation" || raw === "hml" || raw === "preview" || raw === "staging") return "homologation";
  return "development";
}

/**
 * Resolves the MYRYRA API base URL.
 * Only production builds may fall back to the production domain; any other
 * environment must configure EXPO_PUBLIC_MYRYRA_API_URL explicitly, so an HML
 * build can never silently talk to PROD.
 */
export function resolveApiBase(
  configured = process.env.EXPO_PUBLIC_MYRYRA_API_URL,
  environment: AppEnvironment = appEnvironment(),
  isDev: boolean = typeof __DEV__ !== "undefined" && __DEV__
): string | null {
  const value = configured?.trim().replace(/\/+$/, "") ?? "";
  const base = value || (environment === "production" ? PRODUCTION_API : "");
  if (!base) return null;
  const secure = /^https:\/\//i.test(base);
  const localDev = isDev && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d{1,3}\.\d{1,3})(:\d+)?$/i.test(base);
  if (!secure && !localDev) return null;
  if (environment !== "production" && base.toLowerCase() === PRODUCTION_API) return null;
  return base;
}

export function buildLabel(): string {
  const version = process.env.EXPO_PUBLIC_APP_VERSION?.trim() || "0.1.0";
  // Store build: just the version. Test builds keep commit, environment and API so HML is never confused with PROD.
  if (appEnvironment() === "production" && resolveApiBase() === PRODUCTION_API) return `v${version}`;
  const sha = (process.env.EXPO_PUBLIC_GIT_SHA?.trim() || "local").slice(0, 7);
  const env = appEnvironment();
  const envLabel = env === "production" ? "PROD" : env === "homologation" ? "HML" : "DEV";
  let host = "API não configurada";
  const base = resolveApiBase();
  if (base) {
    host = base.replace(/^https?:\/\//i, "");
  }
  return `v${version} · ${sha} · ${envLabel} · ${host}`;
}
