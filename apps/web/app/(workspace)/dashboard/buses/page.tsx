import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BusesHubView } from "../../../../src/features/transport/BusesHubView";

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const resolved = await searchParams;
  if (resolved?.tab === "drivers" || resolved?.tab === "driver") {
    redirect("/dashboard/drivers");
  }
  return (
    <Suspense fallback={null}>
      <BusesHubView />
    </Suspense>
  );
}
