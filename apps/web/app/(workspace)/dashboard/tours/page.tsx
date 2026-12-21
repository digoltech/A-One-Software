import { Suspense } from "react";
import { TripPage } from "../../../../src/features/transport/TripPage";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TripPage />
    </Suspense>
  );
}
