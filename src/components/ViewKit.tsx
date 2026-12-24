"use client";
import { useState } from "react";
import { PackageOpen } from "lucide-react";
export const cats = [
  "Power tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Hand tools",
  "Other",
] as const;
export type Cat = (typeof cats)[number];
export const conditions = ["New", "Excellent", "Good", "Fair"] as const;
export type Condition = (typeof conditions)[number];
export const fmt = (n: number) =>
  new Date(n).toLocaleDateString("en", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const dateISO = () => new Date().toISOString().slice(0, 10);
export function Title({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      {children}
    </div>
  );
}

export function Notice({ message }: { message: string }) {
  return message ? (
    <div role="status" className="notice">
      {message}
    </div>
  ) : null;
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="panel empty">
      <PackageOpen size={31} />
      <p>{text}</p>
    </div>
  );
}

export function State({ children }: { children: React.ReactNode }) {
  return (
    <span
      className={
        "badge state " + String(children).toLowerCase().replaceAll(" ", "-")
      }
    >
      {children}
    </span>
  );
}

export function useOperation() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return {
    message,
    busy,
    run: async (fn: () => Promise<unknown>, success: string) => {
      setBusy(true);
      setMessage("");
      try {
        await fn();
        setMessage(success);
        return true;
      } catch (e) {
        setMessage(
          e instanceof Error
            ? e.message.split("ConvexError: ").pop()?.split("\n")[0] ||
                "Operation failed."
            : "Operation failed.",
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}
