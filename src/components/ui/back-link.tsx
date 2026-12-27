import Link from "next/link";

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="py-1 font-medium text-link underline-offset-2 hover:underline">
      <span aria-hidden="true">← </span>
      {children}
    </Link>
  );
}
