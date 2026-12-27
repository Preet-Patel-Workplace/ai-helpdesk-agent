// Sign-in, using the Better Auth library. There are no passwords: people sign
// in with a link sent to their email.

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import * as z from "zod";
import { db, schema } from "@/db";
import { sendSignInEmail } from "./email";
import { allowSignIn } from "./people";
import { getSiteUrl } from "./site-url";

// A small Better Auth plugin for the demo buttons. It starts a session for a
// sample person without sending an email.
const demoPlugin = {
  id: "demo-sign-in" as const,
  endpoints: {
    signInDemo: createAuthEndpoint(
      { method: "POST", body: z.object({ userId: z.string() }), requireHeaders: true },
      async (ctx) => {
        const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
        if (!user) {
          return { ok: false };
        }
        const session = await ctx.context.internalAdapter.createSession(user.id);
        if (!session) {
          return { ok: false };
        }
        await setSessionCookie(ctx, { session: session, user: user });
        return { ok: true };
      },
    ),
  },
};

// Better Auth can also be opened to the browser at /api/auth. We don't do that:
// everything here is only called from our own server code in src/actions.
export const auth = betterAuth({
  baseURL: getSiteUrl(),
  database: drizzleAdapter(db, { provider: "pg", schema: schema, usePlural: true }),
  session: {
    expiresIn: 60 * 60 * 24 * 14, // 14 days, in seconds
    disableSessionRefresh: true,
  },
  databaseHooks: {
    session: {
      create: {
        // Runs before every new session. Returning false stops the sign-in.
        before: async (session) => {
          const allowed = await allowSignIn(session.userId);
          if (!allowed) {
            return false;
          }
        },
      },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 60 * 15, // 15 minutes, in seconds
      disableSignUp: true, // only invited people can sign in
      storeToken: "hashed", // the real token is only in the email, never in our database
      sendMagicLink: async ({ email, token }) => {
        // Some email apps open every link to scan it, which would use up a
        // one-time link. So the link opens a page with a button instead.
        const link = `${getSiteUrl()}/sign-in/confirm?token=${encodeURIComponent(token)}`;
        await sendSignInEmail(email, link);
      },
    }),
    demoPlugin,
    nextCookies(), // saves the session cookie in Next.js. It has to be last.
  ],
});
