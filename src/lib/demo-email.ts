// Email addresses inside the demo.
//
// Two users can't share an email address, and every demo visitor has their own
// sample company. So inside a demo the company id is added to each address. The
// same address can then be used in many demos, and in a real company too.

// The address of a sample person, like alex@<company id>.example
export function getSamplePersonEmail(emailName: string, organizationId: string): string {
  return `${emailName}@${organizationId}.example`;
}

// The saved address of someone the visitor added, like pat@company.com.<company id>.example
export function getDemoInviteEmail(email: string, organizationId: string): string {
  return `${email}.${organizationId}.example`;
}

// Turns a saved demo address back into a short one for the page. Real
// addresses don't contain a company id, so they stay the same.
export function getDisplayEmail(email: string): string {
  return email
    .replace(/@[0-9a-f-]{36}\.example$/, "@sampleco.example")
    .replace(/\.[0-9a-f-]{36}\.example$/, "");
}
