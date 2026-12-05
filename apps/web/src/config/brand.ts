export interface SocialLinkConfig {
  id: "instagram" | "linkedin" | "youtube" | "x" | "facebook";
  label: string;
  href: string | null;
}

export const OS7_BRAND = {
  name: "OS7",
  websiteUrl: "https://www.os7.in",
  tagline: "BUILDING THE DIGITAL FUTURE.",
  summary:
    "OS7 is a software and digital transformation studio building practical digital products and reliable software systems.",
} as const;

/**
 * Centralized OS7 social links.
 * Leave `href` as `null` until an official destination URL is verified.
 */
export const OS7_SOCIAL_LINKS: readonly SocialLinkConfig[] = [
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/os7.in",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    href: null,
  },
  {
    id: "youtube",
    label: "YouTube",
    href: null,
  },
  {
    id: "x",
    label: "X",
    href: null,
  },
  {
    id: "facebook",
    label: "Facebook",
    href: null,
  },
] as const;
