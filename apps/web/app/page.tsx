import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default async function HomePage() {
  const hasSession = Boolean((await cookies()).get("aone_session")?.value);
  redirect(hasSession ? "/dashboard/home" : "/auth/login");
}
