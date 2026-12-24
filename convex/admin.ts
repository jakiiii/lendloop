import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, fail } from "./lib/access";
export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return (await ctx.db.query("users").take(100)).map((u) => ({
      _id: u._id,
      displayName: u.displayName,
      role: u.role,
      isTrustedLender: u.isTrustedLender,
    }));
  },
});
export const listAllTools = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return (await ctx.db.query("tools").take(100)).map((t) => ({
      _id: t._id,
      name: t.name,
      category: t.category,
      status: t.status,
    }));
  },
});
export const setTrustedLender = mutation({
  args: { id: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, a) => {
    const admin = await requireAdmin(ctx);
    if (!(await ctx.db.get(a.id))) return fail("User unavailable.");
    await ctx.db.patch(a.id, {
      isTrustedLender: a.trusted,
      updatedAt: Date.now(),
    });
    await ctx.db.insert("auditLogs", {
      actorId: admin._id,
      action: "user.trusted",
      resource: String(a.id),
      createdAt: Date.now(),
    });
  },
});
export const listAutomation = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return (await ctx.db.query("automationEvents").order("desc").take(100)).map(
      (e) => ({
        _id: e._id,
        type: e.type,
        toolName: e.toolName,
        status: e.status,
        attempts: e.attempts,
        updatedAt: e.updatedAt,
        error: e.error,
      }),
    );
  },
});
