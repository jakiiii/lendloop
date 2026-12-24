import { notFound } from "next/navigation";
import { ToolDetails, LoanDetails } from "@/components/Views";
import type { Id } from "../../../../../convex/_generated/dataModel";
export default async function Page({
  params,
}: {
  params: Promise<{ section: string; id: string }>;
}) {
  const { section, id } = await params;
  if (!/^[a-z0-9]{20,50}$/.test(id)) return notFound();
  if (section === "tools") return <ToolDetails id={id as Id<"tools">} />;
  if (section === "loans") return <LoanDetails id={id as Id<"loans">} />;
  return notFound();
}
