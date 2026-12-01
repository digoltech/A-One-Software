import { redirect } from "next/navigation";

export const metadata = {
  title: "A-One Fleet Management",
  robots: { index: false, follow: false },
};

export default function PricingPage() {
  redirect("/dashboard");
}
