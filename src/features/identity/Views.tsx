"use client";
import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { Title, Notice, useOperation } from "@/components/ViewKit";
import { api } from "../../../convex/_generated/api";

export function Profile() {
  const u = useQuery(api.users.getCurrentUser),
    update = useMutation(api.users.updateProfile),
    [editedName, setName] = useState<string | null>(null),
    op = useOperation();
  const name = editedName ?? u?.displayName ?? "";
  return (
    <>
      <Title title="Profile" desc="Manage your public community name." />
      <form
        className="panel form"
        onSubmit={(e) => {
          e.preventDefault();
          void op.run(() => update({ displayName: name }), "Profile saved.");
        }}
      >
        <label>
          Display name
          <input
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <p className="muted">
          Role: {u?.role} {u?.isTrustedLender ? " · Trusted lender" : ""}
        </p>
        <button className="btn" disabled={op.busy}>
          Save changes
        </button>
        <Notice message={op.message} />
      </form>
    </>
  );
}
