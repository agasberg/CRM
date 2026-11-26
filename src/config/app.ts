/**
 * App-wide configuration that a non-developer may want to change.
 * Change a value, commit, and Vercel deploys it automatically.
 */
export const appConfig = {
  /** Name shown in the sidebar, browser tab and on the phone home screen. */
  appName: process.env.NEXT_PUBLIC_APP_NAME || "CRM",

  /**
   * Logo. null = show the app name as a text mark.
   * To use a real logo: put the file in public/brand/ and set e.g. "/brand/logo.svg".
   */
  logoSrc: null as string | null,

  /** Time zone used for "today" and for showing dates. */
  timeZone: "Europe/Copenhagen",

  /** Rows per page in lists. */
  pageSize: 50,
} as const;
