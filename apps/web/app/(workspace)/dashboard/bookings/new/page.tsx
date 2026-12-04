import { BookingWorkspace } from "../../../../../src/features/booking/BookingWorkspace";

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{
    tourId?: string;
    pnr?: string;
    tripId?: string;
    draft?: string;
  }>;
}) {
  const params = await searchParams;

  return (
    <BookingWorkspace
      hideHistory
      tourId={params?.tourId ?? params?.tripId}
      pnr={params?.pnr}
      draftId={params?.draft}
    />
  );
}
