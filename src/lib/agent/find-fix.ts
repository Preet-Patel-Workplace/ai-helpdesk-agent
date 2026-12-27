// Basic mode only: finds out whether a message asks for one of the four fixes, by
// looking for words. With AI, Claude does this (see write-answer.ts).

import { getAccountNames, getGroups, getPrinters } from "@/lib/fixes/directory";
import type { FixKind } from "@/lib/fixes/fix-options";
import type { FixWish } from "@/lib/fixes/plan-fix";

const FORGOT_WORDS = ["forgot", "forgotten", "reset", "don't remember", "can't remember", "lost my password"];
const LOCK_WORDS = ["locked out", "unlock", "account is locked", "locked my account", "account got locked"];
const ACCESS_WORDS = ["access", "permission", "add "];
const PRINT_WORDS = ["won't print", "not print", "doesn't print", "can't print", "stuck", "queue"];

function hasOneOf(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word));
}

// Looks for a whole word, so that "hr" isn't found inside "three".
function hasWholeWord(text: string, word: string): boolean {
  return text.split(/[^a-z0-9]+/).includes(word);
}

// Phones often type a curly apostrophe, as in "won’t".
function simplify(text: string): string {
  return text.toLowerCase().replaceAll("’", "'");
}

export async function findFixInText(organizationId: string, message: string): Promise<FixWish | null> {
  const text = simplify(message);

  // Names the message mentions. Each stays empty if nothing is found.
  const accountNames = await getAccountNames(organizationId);
  const groups = await getGroups(organizationId);
  const printers = await getPrinters(organizationId);
  const personName = accountNames.find((name) => text.includes(simplify(name))) ?? "";
  const groupName = groups.find((group) => hasWholeWord(text, group.keyword))?.name ?? "";
  const printerName = printers.find((printer) => text.includes(simplify(printer.name)))?.name ?? "";

  let kind: FixKind;
  if (text.includes("password") && hasOneOf(text, FORGOT_WORDS)) {
    kind = "reset_password";
  } else if (hasOneOf(text, LOCK_WORDS)) {
    kind = "unlock_account";
  } else if (groupName !== "" && hasOneOf(text, ACCESS_WORDS)) {
    kind = "add_to_group";
  } else if (printerName !== "" || (text.includes("print") && hasOneOf(text, PRINT_WORDS))) {
    kind = "clear_print_queue";
  } else {
    return null;
  }
  return { kind, personName, groupName, printerName };
}
