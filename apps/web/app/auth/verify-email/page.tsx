import { VerifyEmailView } from "../../../src/features/auth/components/VerifyEmailView";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const params = await searchParams;
  const initialEmail =
    typeof params.email === "string" ? params.email.trim() : "";
  return <VerifyEmailView initialEmail={initialEmail} />;
}
