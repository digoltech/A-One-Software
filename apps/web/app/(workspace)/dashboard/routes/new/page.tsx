import { FleetRouteForm } from "../../../../../src/features/transport/FleetRouteForm";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { returnTo } = await searchParams;
  return <FleetRouteForm returnTo={returnTo} />;
}
