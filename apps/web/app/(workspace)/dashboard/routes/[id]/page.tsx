import { RouteDetailView } from "../../../../../src/features/transport/RouteDetailView";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RouteDetailView id={id} />;
}
