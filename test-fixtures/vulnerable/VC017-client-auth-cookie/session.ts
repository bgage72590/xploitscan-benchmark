const AUTH_SESSION_COOKIE = "session";

export function persistSessionToken(sessionToken: string): void {
  const secure =
    typeof location !== "undefined" && location.protocol === "https:"
      ? "; Secure"
      : "";

  document.cookie = `${AUTH_SESSION_COOKIE}=${sessionToken}; Path=/; SameSite=Lax${secure}`;
}
