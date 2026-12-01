import { redirect } from "next/navigation";
export const metadata = {
  title: "Software Edition & License | A-One",
  robots: { index: false, follow: false },
};
export default function BillingPage() {
  redirect("/dashboard/billing");
}
