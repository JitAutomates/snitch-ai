/** Redirect destinations come only from trusted deployment configuration. */
export function trustedAppOrigin(): string {
  const configured = process.env["SNITCH_APP_URL"] ?? "https://snitchv1.lovable.app";
  const url = new URL(configured);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("SNITCH_APP_URL must be a credential-free HTTPS URL");
  }
  return url.origin;
}