import Link from "next/link";
import { SmallPage } from "@/components/layout/small-page";
import { mainButton } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <SmallPage title="Page not found">
      <p className="text-muted">The address may be mistyped, or the page has moved.</p>
      <Link href="/home" className={mainButton}>
        Go to Helpdesk
      </Link>
    </SmallPage>
  );
}
