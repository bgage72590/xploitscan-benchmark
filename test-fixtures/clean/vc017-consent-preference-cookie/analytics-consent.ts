export const ANALYTICS_CONSENT_COOKIE = "xploitscan-cookie-consent-v1";
export const ANALYTICS_CONSENT_ACCEPTED = "accepted";
export const ANALYTICS_CONSENT_ESSENTIAL = "essential-only";

export type AnalyticsConsentChoice =
  | typeof ANALYTICS_CONSENT_ACCEPTED
  | typeof ANALYTICS_CONSENT_ESSENTIAL;

export function persistAnalyticsConsentCookie(
  choice: AnalyticsConsentChoice,
): void {
  const maxAge = 60 * 60 * 24 * 365;
  const secure =
    typeof location !== "undefined" && location.protocol === "https:"
      ? "; Secure"
      : "";

  document.cookie = `${ANALYTICS_CONSENT_COOKIE}=${choice}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}
