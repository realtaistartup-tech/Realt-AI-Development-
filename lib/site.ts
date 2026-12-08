/** Public contact address on the company domain: the CEO and lead developer. */
export const CONTACT_EMAIL = "filip@realtai.tech";

export const SOCIAL_LINKS = [
  { key: "instagram", handle: "@realtaihq", href: "https://www.instagram.com/realtaihq" },
  { key: "tiktok", handle: "@realtaihq", href: "https://www.tiktok.com/@realtaihq" },
] as const;

/**
 * The public address search engines and shared links use. Set NEXT_PUBLIC_SITE_URL
 * once there is an own domain; until then Vercel's production address is used.
 */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");
