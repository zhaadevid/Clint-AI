export function isTrustedOAuthOrigin(eventOrigin: string): boolean {
  if (typeof window === "undefined") return false;
  return eventOrigin === window.location.origin;
}
