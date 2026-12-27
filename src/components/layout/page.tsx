import type { ReactNode } from "react";
import { Logo } from "./logo";

type PageProps = {
  title: string;
  description: string;
  children: ReactNode;
};

// The title and content of every signed-in page. On a phone the title sits in a
// dark green box with the logo, because there is no side menu there.
export function Page({ title, description, children }: PageProps) {
  return (
    <>
      <header className="flex flex-col gap-3 rounded-b-[28px] bg-panel px-5 pt-5 pb-6 text-white md:block md:bg-transparent md:p-0 md:text-ink">
        <div className="md:hidden">
          <Logo size={28} />
        </div>
        <h1 className="text-[32px] leading-[1.1] md:text-[40px]">{title}</h1>
        <p className="text-panel-muted md:mt-2 md:text-[17px] md:text-muted">{description}</p>
      </header>
      <div className="flex flex-col gap-5 px-4 py-5 md:px-0 md:py-6">{children}</div>
    </>
  );
}
