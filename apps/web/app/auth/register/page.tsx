import { redirect } from "next/navigation";
import { AccountOpenView } from "../../../src/features/auth/components/AccountOpenView";
import { getRequestUser } from "../../../src/features/auth/server";

export default async function RegisterPage() {
  const user = await getRequestUser();
  if (user) {
    redirect(
      user.role === "SUPER_ADMIN" ? "/dashboard/superadmin" : "/dashboard/home",
    );
  }
  return <AccountOpenView />;
}
