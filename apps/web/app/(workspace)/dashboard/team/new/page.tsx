import { TeamMemberNewForm } from "../../../../../src/features/management/TeamMemberNewForm";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ roleId?: string }>;
}) {
  const query = await searchParams;
  return <TeamMemberNewForm initialRoleId={query.roleId} />;
}
