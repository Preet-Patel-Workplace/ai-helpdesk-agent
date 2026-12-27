// The six-digit code for the identity check before a password reset.

import { createHash } from "node:crypto";

// We save only this scrambled version of the code. The request id is mixed in, so
// the same code looks different for every request.
export function hashCode(requestId: string, code: string): string {
  return createHash("sha256").update(requestId + ":" + code).digest("hex");
}
