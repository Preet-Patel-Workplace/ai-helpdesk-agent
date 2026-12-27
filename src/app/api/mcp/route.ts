// The address that AI apps connect to: /api/mcp. It checks the access key first, and
// only then lets the MCP library read the request.

import { createMcpHandler, originValidationResponse } from "@modelcontextprotocol/server";
import { findCaller } from "@/lib/access-keys";
import { makeMcpServer } from "@/lib/mcp/server";
import { isUnderLimit } from "@/lib/rate-limit";
import { getSiteUrl } from "@/lib/site-url";

const REQUESTS_PER_HOUR = 300;
const MAX_BODY_BYTES = 64 * 1024;

export async function POST(request: Request): Promise<Response> {
  // Browsers send an "Origin" header. The MCP rules say to refuse other websites.
  const wrongOrigin = originValidationResponse(request, [new URL(getSiteUrl()).hostname]);
  if (wrongOrigin) {
    return wrongOrigin;
  }

  // Only the key counts here. The sign-in cookie of the website is never used.
  const caller = await findCaller(request.headers.get("authorization"));
  if (!caller) {
    return Response.json(
      { error: "This access key is missing, wrong or expired. Create one on the AI apps page of the helpdesk." },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
    );
  }
  if (!(await isUnderLimit("mcp:" + caller.userId, REQUESTS_PER_HOUR, 60))) {
    return Response.json({ error: "Too many requests. Wait an hour, then try again." }, { status: 429 });
  }

  const handler = createMcpHandler(() => makeMcpServer(caller), {
    maxRequestBodySize: MAX_BODY_BYTES,
    maxSubscriptions: 0, // our tools never change, so an app has nothing to wait for
  });
  return handler.fetch(request);
}
