import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "First-Run Setup | A-One Fleet Management",
  description: "Bootstrap and configure your standalone A-One installation.",
};

export default function SetupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
