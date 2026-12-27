// The how-to guides: reading, searching, and the changes IT staff can make.

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { type Database, db, schema } from "@/db";
import { addToLog } from "./activity-log";

const { guides } = schema;

export type Guide = typeof guides.$inferSelect;

// What a person fills in on the guide form.
export type GuideText = {
  title: string;
  description: string;
  steps: string[];
  keywords: string;
};

// The IT staff member who is making the change.
type Editor = {
  userId: string;
  name: string;
  organizationId: string;
};

// ---------- Reading ----------

export async function getGuides(organizationId: string): Promise<Guide[]> {
  return db
    .select()
    .from(guides)
    .where(eq(guides.organizationId, organizationId))
    .orderBy(asc(guides.isRetired), asc(guides.title)); // retired guides come last
}

// Returns null if the guide doesn't exist or belongs to another company.
export async function getGuide(organizationId: string, guideId: string): Promise<Guide | null> {
  const rows = await db
    .select()
    .from(guides)
    .where(and(eq(guides.id, guideId), eq(guides.organizationId, organizationId)));
  return rows[0] ?? null;
}

// Finds the titles for the "Source" links under an answer.
export async function getGuideTitles(organizationId: string, guideIds: string[]) {
  return db
    .select({ id: guides.id, title: guides.title })
    .from(guides)
    .where(and(eq(guides.organizationId, organizationId), inArray(guides.id, guideIds)));
}

// ---------- Searching ----------

export type FoundGuide = Guide & {
  // How many of the search words are in the title or the "other words" field.
  titleMatches: number;
};

// Finds the guides that fit a problem best, using the text search that is built
// into PostgreSQL. It ignores small words like "the", and treats "crashing" and
// "crashes" as the same word.
export async function searchGuides(organizationId: string, searchText: string, limit = 4): Promise<FoundGuide[]> {
  // PostgreSQL joins the words with & (all words must match). We replace it with
  // | (any word may match), because people describe problems in many ways.
  const query = sql`replace(plainto_tsquery('english', ${searchText})::text, '&', '|')::tsquery`;

  // A match in the title or keywords (A) counts more than one in the text (C).
  const titleWords = sql`to_tsvector('english', ${guides.title} || ' ' || ${guides.keywords})`;
  const textWords = sql`to_tsvector('english', ${guides.description} || ' ' || array_to_string(${guides.steps}, ' '))`;
  const allWords = sql`(setweight(${titleWords}, 'A') || setweight(${textWords}, 'C'))`;

  const titleMatches = sql<number>`(
    SELECT count(*)::int
    FROM unnest(tsvector_to_array(to_tsvector('english', ${searchText}))) AS word
    WHERE word = ANY (tsvector_to_array(${titleWords}))
  )`;

  const rows = await db
    .select({ guide: guides, titleMatches: titleMatches })
    .from(guides)
    .where(
      and(eq(guides.organizationId, organizationId), eq(guides.isRetired, false), sql`${allWords} @@ ${query}`),
    )
    .orderBy(desc(sql`ts_rank(${allWords}, ${query})`), asc(guides.title))
    .limit(limit);

  return rows.map((row) => ({ ...row.guide, titleMatches: row.titleMatches }));
}

// ---------- Changes IT staff can make ----------

export async function addGuide(editor: Editor, text: GuideText): Promise<string> {
  return db.transaction(async (tx) => {
    const newGuides = await tx
      .insert(guides)
      .values({ organizationId: editor.organizationId, ...text })
      .returning();
    await logGuideChange(tx, editor, "guide.added", `Added the guide "${text.title}"`);
    return newGuides[0].id;
  });
}

// Returns false if the guide isn't in the editor's company.
export async function changeGuide(editor: Editor, guideId: string, text: GuideText): Promise<boolean> {
  return db.transaction(async (tx) => {
    const changed = await tx
      .update(guides)
      .set({ ...text, updatedAt: new Date() })
      .where(and(eq(guides.id, guideId), eq(guides.organizationId, editor.organizationId)))
      .returning();
    if (changed.length === 0) {
      return false;
    }
    await logGuideChange(tx, editor, "guide.changed", `Changed the guide "${text.title}"`);
    return true;
  });
}

// Retiring a guide stops the agent from using it. It can be brought back.
export async function setGuideRetired(editor: Editor, guideId: string, isRetired: boolean): Promise<boolean> {
  return db.transaction(async (tx) => {
    const changed = await tx
      .update(guides)
      .set({ isRetired: isRetired, updatedAt: new Date() })
      .where(and(eq(guides.id, guideId), eq(guides.organizationId, editor.organizationId)))
      .returning();
    if (changed.length === 0) {
      return false;
    }
    const title = changed[0].title;
    if (isRetired) {
      await logGuideChange(tx, editor, "guide.retired", `Retired the guide "${title}"`);
    } else {
      await logGuideChange(tx, editor, "guide.brought_back", `Brought back the guide "${title}"`);
    }
    return true;
  });
}

async function logGuideChange(tx: Database, editor: Editor, action: string, summary: string) {
  await addToLog(tx, {
    organizationId: editor.organizationId,
    actorId: editor.userId,
    actorName: editor.name,
    action: action,
    summary: summary,
  });
}
