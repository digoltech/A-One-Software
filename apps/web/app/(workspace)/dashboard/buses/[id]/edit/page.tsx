import { BusFormWorkspace } from "../../../../../../src/features/transport/BusFormWorkspace";
import { FleetBusForm } from "../../../../../../src/features/transport/FleetBusForm";

export default async function EditBusPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (
    query.step === "layout" ||
    query.step === "seats" ||
    query.step === "photos"
  ) {
    return (
      <BusFormWorkspace
        busId={id}
        initialStep={
          query.step === "layout" ? 2 : query.step === "seats" ? 1 : 0
        }
      />
    );
  }
  return <FleetBusForm busId={id} />;
}
