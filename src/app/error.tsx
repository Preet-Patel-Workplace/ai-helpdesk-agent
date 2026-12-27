"use client"; // Next.js needs error pages to run in the browser

import { SmallPage } from "@/components/layout/small-page";
import { mainButton } from "@/components/ui/button";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <SmallPage title="Something went wrong">
      <p className="text-muted">The page couldn&apos;t load. Trying again often works.</p>
      <button type="button" onClick={() => retry()} className={mainButton}>
        Try again
      </button>
    </SmallPage>
  );
}
