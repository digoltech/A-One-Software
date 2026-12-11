import { FleetBusForm } from "../../../../../src/features/transport/FleetBusForm";

export default async function NewBusPage({
  searchParams,
}: {
  searchParams: Promise<{ operatorId?: string; returnTo?: string }>;
}) {
  const { operatorId, returnTo } = await searchParams;
  return <FleetBusForm initialOperatorId={operatorId} returnTo={returnTo} />;
}
