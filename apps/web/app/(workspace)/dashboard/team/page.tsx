import { Suspense } from "react";
import { TeamHubView } from "../../../../src/features/management/TeamHubView";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TeamHubView />
    </Suspense>
  );
}
