import { FinanceVoucherView } from "../../../../../../src/features/finance/FinanceVoucherView";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <FinanceVoucherView id={id} backHref="/dashboard/finance?tab=payments" />
  );
}
