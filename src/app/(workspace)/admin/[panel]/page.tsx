import { AdminGate } from "@/components/Views";
import { notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ panel: string }>;
}) {
  const { panel } = await params;
  if (!["tools", "loans", "users", "automation"].includes(panel))
    return notFound();
  return <AdminGate panel={panel} />;
}
