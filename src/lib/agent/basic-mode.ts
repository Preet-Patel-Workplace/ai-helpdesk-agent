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

export function guessCategory(text: string): { category: Category; reason: string } {
  const lowerText = text.toLowerCase();
  for (const line of CATEGORY_WORDS) {
    const foundWord = line.words.find((word) => lowerText.includes(word));
    if (foundWord) {
      return { category: line.category, reason: `The message contains "${foundWord}".` };
    }
  }
  return { category: "other", reason: "The message contains none of the words that basic mode knows." };
}

// One matching word can be a coincidence, so we ask for two.
const MIN_TITLE_MATCHES = 2;

export function writeBasicAnswer(
  guides: FoundGuide[],
  isFirstMessage: boolean,
): { answer: Answer; reason: string } {
  const bestGuide = guides[0];

  // Why a person is needed. It stays empty if the best guide is good enough.
  let whyPerson = "";
  if (!isFirstMessage) {
    whyPerson = "Without AI, the agent can't understand a follow-up message, so a person reads it.";
  } else if (!bestGuide) {
    whyPerson = "No guide has any of the words in the message.";
  } else if (bestGuide.titleMatches < MIN_TITLE_MATCHES) {
    whyPerson = `No guide clearly fits. The best one is "${bestGuide.title}", and fewer than ${MIN_TITLE_MATCHES} words match its title or keywords.`;
  }

  if (whyPerson !== "") {
    return {
      answer: {
        outcome: "person",
        reply:
          "I couldn't find a guide that clearly fits, so I'm passing your ticket to IT staff. They will reply here.",
        steps: [],
        guideIds: [],
      },
      reason: whyPerson,
    };
  }
  return {
    answer: {
      outcome: "answered",
      reply: bestGuide.description,
      steps: bestGuide.steps,
      guideIds: [bestGuide.id],
    },
    reason: `It is the best match, and ${bestGuide.titleMatches} words match its title or keywords. At least ${MIN_TITLE_MATCHES} are needed.`,
  };
}
