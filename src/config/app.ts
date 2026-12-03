/**
 * App-wide configuration that a non-developer may want to change.
 * Change a value, commit, and Vercel deploys it automatically.
 */
export const appConfig = {
  /** Name shown in the sidebar, browser tab and on the phone home screen. */
  appName: process.env.NEXT_PUBLIC_APP_NAME || "CRM",

  /**
   * Company logo, shown top left next to the app name (and on the login page).
   * Two versions: a light one for the dark-blue menu, a dark one for white backgrounds.
   * To change it: replace the files in public/brand/. Set both to null to show only the app name.
   */
  logo: {
    onNavy: "/brand/logo-hvid.svg" as string | null,
    onLight: "/brand/logo-blaa.svg" as string | null,
    /** Larger logo with the slogan, shown on the login page. */
    withSlogan: "/brand/logo-blaa-slogan.svg" as string | null,
    /** Read aloud by screen readers. */
    alt: "VTI",
  },

  /** Time zone used for "today" and for showing dates. */
  timeZone: "Europe/Copenhagen",

  /** Rows per page in lists. */
  pageSize: 50,
} as const;
