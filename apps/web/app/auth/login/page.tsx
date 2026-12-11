import { redirect } from "next/navigation";
import { LoginView } from "../../../src/features/auth/components/LoginView";
import { getRequestUser } from "../../../src/features/auth/server";

export default async function LoginRoute() {
  const user = await getRequestUser();
  if (user) {
    redirect(
      user.role === "SUPER_ADMIN" ? "/dashboard/superadmin" : "/dashboard/home",
    );
  }
  return <LoginView />;
}
