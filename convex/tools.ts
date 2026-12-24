import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internal } from "./_generated/api";
import { category, condition } from "./schema";
import { requireUser, requireAdmin, bounded, fail } from "./lib/access";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
const fields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};
async function available(ctx: QueryCtx | MutationCtx, t: Doc<"tools">) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", t._id).eq("status", "active"),
    )
    .collect();
  const now = Date.now();
  return !loans.some((l) => l.status === "active" && l.startDate <= now);
}
export const listPublicTools = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .take(100);
    const result = [];
    for (const t of rows)
      if (await available(ctx, t))
        result.push({ name: t.name, category: t.category });
    return result;
  },
});
async function display(ctx: QueryCtx, t: Doc<"tools">, userId: Id<"users">) {
  const owner = await ctx.db.get(t.ownerId);
  return {
    _id: t._id,
    name: t.name,
    category: t.category,
    condition: t.condition,
    description: t.description,
    status: t.status,
    isMine: t.ownerId === userId,
    available: await available(ctx, t),
    trusted: owner?.isTrustedLender ?? false,
    lender: owner?.displayName ?? "Neighbor",
  };
}
export const listTools = query({
  args: { category: v.optional(category) },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx);
    const list = a.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category_status", (q) =>
            q.eq("category", a.category!).eq("status", "active"),
          )
          .take(100)
      : await ctx.db
          .query("tools")
          .withIndex("by_status", (q) => q.eq("status", "active"))
          .take(100);
    return Promise.all(list.map((t) => display(ctx, t, u._id)));
  },
});
export const getToolDetails = query({
  args: { id: v.id("tools") },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx);
    const t = await ctx.db.get(a.id);
    if (!t || t.status !== "active") return null;
    return display(ctx, t, u._id);
  },
});
export const listMyTools = query({
  args: {},
  handler: async (ctx) => {
    const u = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", u._id))
      .filter((q) => q.eq(q.field("status"), "active"))
      .take(100);
  },
});
const clean = (a: { name: string; description: string }) => ({
  name: bounded(a.name, 2, 100),
  description: bounded(a.description, 5, 500),
});
export const createTool = mutation({
  args: fields,
  handler: async (ctx, a) => {
    const u = await requireUser(ctx);
    const now = Date.now();
    return ctx.db.insert("tools", {
      ...a,
      ...clean(a),
      ownerId: u._id,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
  },
});
export const updateTool = mutation({
  args: { id: v.id("tools"), ...fields },
  handler: async (ctx, { id, ...a }) => {
    const u = await requireUser(ctx),
      t = await ctx.db.get(id);
    if (!t || t.ownerId !== u._id || t.status !== "active")
      return fail("Listing unavailable.");
    await ctx.db.patch(id, { ...a, ...clean(a), updatedAt: Date.now() });
  },
});
async function archive(ctx: MutationCtx, id: Id<"tools">, actor: Doc<"users">) {
  const t = await ctx.db.get(id);
  if (
    !t ||
    t.status !== "active" ||
    (t.ownerId !== actor._id && actor.role !== "admin")
  )
    return fail("Listing unavailable.");
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", id))
    .collect();
  if (actor.role !== "admin" && loans.some((l) => l.status === "active"))
    return fail("Return active loans before removing the listing.");
  const pending = await ctx.db
    .query("borrowRequests")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", id).eq("status", "pending"),
    )
    .collect();
  if (actor.role !== "admin" && pending.length)
    return fail("Resolve pending requests before removing the listing.");
  const now = Date.now();
  for (const r of pending) {
    await ctx.db.patch(r._id, {
      status: "cancelled",
      updatedAt: now,
      respondedAt: now,
    });
    const eventId = await ctx.db.insert("automationEvents", {
      type: "borrow_request.cancelled",
      requestId: r._id,
      recipientId: r.borrowerId,
      toolName: t.name,
      status: "pending",
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.automation.dispatchEvent, {
      eventId,
    });
  }
  await ctx.db.patch(id, {
    status: "archived",
    deletedAt: now,
    updatedAt: now,
  });
  await ctx.db.insert("auditLogs", {
    actorId: actor._id,
    action: "tool.archive",
    resource: String(id),
    createdAt: now,
  });
}
export const deleteTool = mutation({
  args: { id: v.id("tools") },
  handler: async (ctx, a) => archive(ctx, a.id, await requireUser(ctx)),
});
export const removeListing = mutation({
  args: { id: v.id("tools") },
  handler: async (ctx, a) => archive(ctx, a.id, await requireAdmin(ctx)),
});

export const listPublicToolsPage = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, a) => {
    const rows = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .paginate(a.paginationOpts);
    const page = [];
    for (const t of rows.page)
      if (await available(ctx, t))
        page.push({ name: t.name, category: t.category });
    return { ...rows, page };
  },
});
export const listToolsPage = query({
  args: {
    category: v.optional(category),
    search: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx),
      term = (a.search ?? "").trim().slice(0, 100);
    const rows = term
      ? await ctx.db
          .query("tools")
          .withSearchIndex("search_name", (q) => {
            const base = q.search("name", term).eq("status", "active");
            return a.category ? base.eq("category", a.category) : base;
          })
          .paginate(a.paginationOpts)
      : a.category
        ? await ctx.db
            .query("tools")
            .withIndex("by_category_status", (q) =>
              q.eq("category", a.category!).eq("status", "active"),
            )
            .paginate(a.paginationOpts)
        : await ctx.db
            .query("tools")
            .withIndex("by_status", (q) => q.eq("status", "active"))
            .paginate(a.paginationOpts);
    return {
      ...rows,
      page: await Promise.all(rows.page.map((t) => display(ctx, t, u._id))),
    };
  },
});
