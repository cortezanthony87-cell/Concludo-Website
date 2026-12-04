/** One plain line to identify a team member: their sign-in email, else their name. Never an ID. */
export function memberLabel(m: { profiles?: { email?: string | null; full_name?: string | null } | null }): string {
  const email = m.profiles?.email?.trim();
  if (email) return email;
  const name = m.profiles?.full_name?.trim();
  if (name) return name;
  return 'Member (details not available)';
}
