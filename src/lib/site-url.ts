// Returns the web address of the app, for example https://helpdesk.example.com
// It is needed to build the links that go into emails.
export function getSiteUrl(): string {
  if (process.env.BETTER_AUTH_URL) {
    return process.env.BETTER_AUTH_URL;
  }
  // Vercel sets this one by itself for preview versions of the site.
  if (process.env.VERCEL_BRANCH_URL) {
    return "https://" + process.env.VERCEL_BRANCH_URL;
  }
  throw new Error("Set BETTER_AUTH_URL to the address of the app.");
}
