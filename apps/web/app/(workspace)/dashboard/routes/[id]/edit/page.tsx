import { FleetRouteForm } from "../../../../../../src/features/transport/FleetRouteForm";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <FleetRouteForm routeId={id} />;
}
