import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { current, requireUser, bounded, fail } from "./lib/access";
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const u = await current(ctx);
    return u
      ? {
          _id: u._id,
          displayName: u.displayName,
          role: u.role,
          isTrustedLender: u.isTrustedLender,
        }
      : null;
  },
});
export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return fail("Authentication required.");
    const existing = await current(ctx);
    if (existing) return existing._id;
    const now = Date.now(),
      displayName =
        (identity.name || identity.nickname || "Neighbor")
          .trim()
          .slice(0, 80) || "Neighbor";
    return await ctx.db.insert("users", {
      identitySubject: identity.tokenIdentifier,
      displayName,
      role: "user",
      isTrustedLender: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});
export const updateProfile = mutation({
  args: { displayName: v.string() },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx);
    await ctx.db.patch(u._id, {
      displayName: bounded(a.displayName, 2, 80),
      updatedAt: Date.now(),
    });
  },
});
export const bootstrapAdmin = internalMutation({
  args: { identitySubject: v.string() },
  handler: async (ctx, a) => {
    const u = await ctx.db
      .query("users")
      .withIndex("by_identitySubject", (q) =>
        q.eq("identitySubject", a.identitySubject),
      )
      .unique();
    if (!u) return fail("User must sign in first.");
    await ctx.db.patch(u._id, { role: "admin", updatedAt: Date.now() });
    await ctx.db.insert("auditLogs", {
      actorId: u._id,
      action: "admin.bootstrap",
      resource: String(u._id),
      createdAt: Date.now(),
    });
  },
});
