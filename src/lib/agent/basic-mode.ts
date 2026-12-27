// Basic mode works without AI. The app uses it when there is no Claude key, when
// the daily limit is reached, or when Claude can't be reached. It sorts tickets
// by looking for words, and shows the best guide without changing its text.

import type { FoundGuide } from "@/lib/guides";
import type { Category } from "@/lib/ticket-options";
import type { Answer } from "./write-answer";

// The first line with a word that is in the message decides the category, so the
// order matters: "I can't open the shared drive" is about access, not software.
const CATEGORY_WORDS: { category: Category; words: string[] }[] = [
  { category: "access", words: ["access", "permission", "shared drive", "shared folder"] },
  { category: "account", words: ["password", "locked", "sign in", "log in", "login"] },
  { category: "printer", words: ["print", "scanner"] },
  { category: "network", words: ["wifi", "wi-fi", "internet", "vpn", "network"] },
  { category: "email", words: ["outlook", "email", "e-mail", "inbox", "phishing"] },
  { category: "hardware", words: ["laptop", "screen", "monitor", "keyboard", "mouse", "headset", "phone"] },
  { category: "software", words: ["install", "software", "program", "teams", "excel", "word"] },
];

export function guessCategory(text: string): Category {
  const lowerText = text.toLowerCase();
  for (const line of CATEGORY_WORDS) {
    if (line.words.some((word) => lowerText.includes(word))) {
      return line.category;
    }
  }
  return "other";
}

// One matching word can be a coincidence, so we ask for two.
const MIN_TITLE_MATCHES = 2;

export function writeBasicAnswer(guides: FoundGuide[], isFirstMessage: boolean): Answer {
  const bestGuide = guides[0];

  // Without AI we can't understand a follow-up message, so a person reads it.
  if (!isFirstMessage || !bestGuide || bestGuide.titleMatches < MIN_TITLE_MATCHES) {
    return {
      outcome: "person",
      reply: "I couldn't find a guide that clearly fits, so I'm passing your ticket to IT staff. They will reply here.",
      steps: [],
      guideIds: [],
    };
  }
  return {
    outcome: "answered",
    reply: bestGuide.description,
    steps: bestGuide.steps,
    guideIds: [bestGuide.id],
  };
}
