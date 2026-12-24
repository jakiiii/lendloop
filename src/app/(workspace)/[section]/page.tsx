import { notFound } from "next/navigation";
import {
  Dashboard,
  Browse,
  Listings,
  Requests,
  Loans,
  Profile,
} from "@/components/Views";
export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  switch ((await params).section) {
    case "dashboard":
      return <Dashboard />;
    case "tools":
      return <Browse />;
    case "my-listings":
      return <Listings />;
    case "my-requests":
      return <Requests />;
    case "incoming-requests":
      return <Requests incoming />;
    case "loans":
      return <Loans />;
    case "profile":
      return <Profile />;
    default:
      return notFound();
  }
}
