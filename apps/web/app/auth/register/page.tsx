import { Translate } from "../../../src/i18n/Translate";
import { cn } from "../../../src/lib/utils";
import Link from "next/link";
import { AuthLayout } from "../../../src/features/auth/components/AuthLayout";

export default function RegisterPage() {
  return (
    <AuthLayout>
      <div className={cn("auth-card-stack")}>
        <div className={cn("auth-heading")}>
          <p className={cn("eyebrow")}>
            <Translate text={"INVITATION ONLY"} />
          </p>
          <h2>
            <Translate text={"Registration is disabled"} />
          </h2>
          <p>
            <Translate
              text={
                "Public self-registration is disabled for A-One. Please contact your system administrator for an invitation link, or sign in with your existing credentials."
              }
            />
          </p>
        </div>
        <div style={{ marginTop: "1rem" }}>
          <Link href="/auth/login" className={cn("btn-primary")} style={{ display: "inline-block", width: "100%", textAlign: "center" }}>
            <Translate text={"Return to Sign In"} />
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
