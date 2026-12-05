import { FleetBusForm } from "../../../../../src/features/transport/FleetBusForm";

export default async function NewBusPage({
  searchParams,
}: {
  searchParams: Promise<{ operatorId?: string }>;
}) {
  const { operatorId } = await searchParams;
  return <FleetBusForm initialOperatorId={operatorId} />;
}
