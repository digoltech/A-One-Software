import { FleetDriverForm } from "../../../../../src/features/transport/FleetDriverForm";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ operatorId?: string; returnTo?: string }>;
}) {
  const query = await searchParams;
  return (
    <FleetDriverForm
      initialOperatorId={query.operatorId}
      returnTo={query.returnTo}
    />
  );
}
