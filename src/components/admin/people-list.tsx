"use client";

import { useState, useTransition } from "react";
import {
  cancelInviteAction,
  changeRoleAction,
  turnAccessOffAction,
  turnAccessOnAction,
} from "@/actions/people-actions";
import { Dropdown } from "@/components/ui/dropdown";
import { FormMessage, type FormResult } from "@/components/ui/form-message";
import { type Role, ROLE_OPTIONS } from "@/lib/roles";

type Person = {
  membershipId: string;
  name: string;
  email: string;
  role: Role;
  status: "invited" | "active" | "off";
  inviteExpired: boolean;
  isMe: boolean;
};

function getStatusText(person: Person): string {
  if (person.inviteExpired) return "Invite expired";
  if (person.status === "invited") return "Invited";
  if (person.status === "active") return "Active";
  return "Off";
}

export function PeopleList({ people }: { people: Person[] }) {
  const [result, setResult] = useState<FormResult>({});
  // isSaving is true while the server is working. The controls are turned off
  // during that time.
  const [isSaving, startSaving] = useTransition();

  function handleRoleChange(person: Person, newRole: string) {
    startSaving(async () => {
      setResult(await changeRoleAction(person.membershipId, newRole));
    });
  }

  function handleAccessButton(person: Person) {
    startSaving(async () => {
      if (person.status === "invited") {
        setResult(await cancelInviteAction(person.membershipId));
      } else if (person.status === "active") {
        setResult(await turnAccessOffAction(person.membershipId));
      } else {
        setResult(await turnAccessOnAction(person.membershipId));
      }
    });
  }

  return (
    <div>
      <FormMessage result={result} />
      <ul>
        {people.map((person) => {
          const displayName = person.name || person.email;

          let buttonText = "Turn on";
          if (person.status === "invited") buttonText = "Cancel invite";
          if (person.status === "active") buttonText = "Turn off";

          return (
            <li
              key={person.membershipId}
              className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-line py-3.5 first:border-t-0"
            >
              <div className="min-w-0 flex-[1_1_220px]">
                <div className="font-semibold [overflow-wrap:anywhere]">{displayName}</div>
                {person.name && (
                  <div className="text-[15px] text-muted [overflow-wrap:anywhere]">{person.email}</div>
                )}
              </div>
              <div className="w-[104px] text-[15px] font-medium">{getStatusText(person)}</div>
              <div className="w-[146px]">
                <Dropdown
                  label={"Role for " + displayName}
                  options={ROLE_OPTIONS}
                  value={person.role}
                  disabled={person.isMe || isSaving}
                  onChange={(newRole) => handleRoleChange(person, newRole)}
                />
              </div>
              <div className="w-[132px]">
                {person.isMe ? (
                  <span className="text-[15px] text-muted">This is you</span>
                ) : (
                  <button
                    type="button"
                    aria-label={`${buttonText}: ${displayName}`}
                    disabled={isSaving}
                    onClick={() => handleAccessButton(person)}
                    className="min-h-[46px] rounded-full border-2 border-field px-4 text-[15px] font-semibold disabled:opacity-60"
                  >
                    {buttonText}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
