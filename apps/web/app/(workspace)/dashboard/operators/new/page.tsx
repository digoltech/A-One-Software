import { OperatorAddPage } from "../../../../../src/features/transport/OperatorAddPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { returnTo } = await searchParams;
  return <OperatorAddPage returnTo={returnTo} />;
}
