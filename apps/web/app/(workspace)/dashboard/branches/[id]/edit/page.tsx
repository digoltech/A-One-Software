import { BranchFormView } from "../../../../../../src/features/management/BranchFormView";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BranchFormView branchId={id} />;
}
