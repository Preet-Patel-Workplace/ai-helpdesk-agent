import { ROLE_LABELS, ROLES } from "@/lib/roles";

// The choices inside a role dropdown.
export function RoleOptions() {
  return ROLES.map((role) => (
    <option key={role} value={role}>
      {ROLE_LABELS[role]}
    </option>
  ));
}
