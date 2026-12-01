import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Privacy Policy",
  description:
    "Learn how A-One uses and protects account, booking and passenger information.",
  path: "/privacy-policy",
});
export default function PageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
