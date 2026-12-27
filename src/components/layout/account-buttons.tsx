import { openDemo, signOut } from "@/actions/auth-actions";
import { SubmitButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const buttonStyle =
  "flex min-h-[46px] w-full items-center gap-3 rounded-[14px] px-3.5 text-left text-[15px] font-medium text-panel-muted hover:text-white disabled:opacity-60 md:short:min-h-[36px]";

// The sign-out button. In the demo there are also buttons to switch between
// the three sample people.
export function AccountButtons({ isDemo }: { isDemo: boolean }) {
  return (
    <div>
      {isDemo && (
        <form action={openDemo} aria-label="Switch demo view">
          <p className="px-3.5 pb-1 text-sm text-panel-muted">See the demo as</p>
          <SubmitButton name="role" value="employee" className={buttonStyle}>
            <Icon name="chat" />
            Employee
          </SubmitButton>
          <SubmitButton name="role" value="it_staff" className={buttonStyle}>
            <Icon name="approvals" />
            IT staff
          </SubmitButton>
          <SubmitButton name="role" value="admin" className={buttonStyle}>
            <Icon name="admin" />
            Admin
          </SubmitButton>
        </form>
      )}
      <form action={signOut} className={isDemo ? "mt-2 border-t border-panel-raised pt-2 md:short:mt-1 md:short:pt-1" : ""}>
        <SubmitButton className={buttonStyle}>
          <Icon name="leave" />
          {isDemo ? "Leave demo" : "Sign out"}
        </SubmitButton>
      </form>
    </div>
  );
}
