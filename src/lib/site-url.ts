// Returns the web address of the app, for example https://helpdesk.example.com
// It is needed to build the links that go into emails.
export function getSiteUrl(): string {
  // Set in .env on your own computer.
  if (process.env.BETTER_AUTH_URL) {
    return process.env.BETTER_AUTH_URL;
  }
  // Vercel sets the next two by itself. The first is the address of the live
  // site, and the second is the address of a preview version.
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL;
  }
  if (process.env.VERCEL_BRANCH_URL) {
    return "https://" + process.env.VERCEL_BRANCH_URL;
  }
  throw new Error("Set BETTER_AUTH_URL to the address of the app.");
}
