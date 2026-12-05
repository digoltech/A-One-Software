import { DriverProfileView } from "../../../../../src/features/transport/DriverProfileView";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DriverProfileView id={id} />;
}
