import { redirect } from "next/navigation";

export default async function TripEditRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/dashboard/tours/${encodeURIComponent(id)}/edit`);
}
