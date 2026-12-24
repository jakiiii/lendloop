import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireUser, validDates, overlaps, fail } from "./lib/access";
import { internal } from "./_generated/api";
async function event(
  ctx: MutationCtx,
  r: Doc<"borrowRequests">,
  t: Doc<"tools">,
  type: string,
) {
  const now = Date.now();
  const eventId = await ctx.db.insert("automationEvents", {
    type,
    requestId: r._id,
    recipientId:
      type === "borrow_request.created" || type === "borrow_request.cancelled"
        ? r.lenderId
        : r.borrowerId,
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
export const createRequest = mutation({
  args: { toolId: v.id("tools"), startDate: v.number(), endDate: v.number() },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx),
      t = await ctx.db.get(a.toolId);
    if (!t || t.status !== "active") return fail("Listing unavailable.");
    if (t.ownerId === u._id) return fail("You cannot borrow your own tool.");
    validDates(a.startDate, a.endDate);
    const booked = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", a.toolId))
      .collect();
    if (
      booked.some(
        (l) =>
          l.status === "active" &&
          overlaps(a.startDate, a.endDate, l.startDate, l.dueDate),
      )
    )
      return fail("Dates unavailable.");
    const pending = await ctx.db
      .query("borrowRequests")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", a.toolId).eq("status", "pending"),
      )
      .collect();
    if (
      pending.some(
        (r) =>
          r.borrowerId === u._id &&
          overlaps(a.startDate, a.endDate, r.startDate, r.endDate),
      )
    )
      return fail("You already have a pending request for these dates.");
    const now = Date.now();
    const id = await ctx.db.insert("borrowRequests", {
      ...a,
      borrowerId: u._id,
      lenderId: t.ownerId,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    await event(ctx, (await ctx.db.get(id))!, t, "borrow_request.created");
    return id;
  },
});
async function transition(
  ctx: MutationCtx,
  id: Doc<"borrowRequests">["_id"],
  to: "approved" | "declined" | "cancelled",
) {
  const u = await requireUser(ctx),
    r = await ctx.db.get(id);
  if (!r) return fail("Request unavailable.");
  if ((to === "cancelled" ? r.borrowerId : r.lenderId) !== u._id)
    return fail("Request unavailable.");
  if (r.status !== "pending") return fail("Request is no longer pending.");
  const t = await ctx.db.get(r.toolId);
  if (!t || t.status !== "active") return fail("Listing unavailable.");
  const now = Date.now();
  if (to === "approved") {
    validDates(r.startDate, r.endDate, now);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", r.toolId))
      .collect();
    if (
      loans.some(
        (l) =>
          l.status === "active" &&
          overlaps(r.startDate, r.endDate, l.startDate, l.dueDate),
      )
    )
      return fail("Dates no longer available.");
    if (
      await ctx.db
        .query("loans")
        .withIndex("by_request", (q) => q.eq("requestId", id))
        .unique()
    )
      return fail("Loan already exists.");
    await ctx.db.insert("loans", {
      requestId: id,
      toolId: r.toolId,
      lenderId: r.lenderId,
      borrowerId: r.borrowerId,
      startDate: r.startDate,
      dueDate: r.endDate,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
  }
  await ctx.db.patch(id, { status: to, updatedAt: now, respondedAt: now });
  await event(ctx, r, t, "borrow_request." + to);
}
export const approveRequest = mutation({
  args: { id: v.id("borrowRequests") },
  handler: (ctx, a) => transition(ctx, a.id, "approved"),
});
export const declineRequest = mutation({
  args: { id: v.id("borrowRequests") },
  handler: (ctx, a) => transition(ctx, a.id, "declined"),
});
export const cancelRequest = mutation({
  args: { id: v.id("borrowRequests") },
  handler: (ctx, a) => transition(ctx, a.id, "cancelled"),
});
async function view(ctx: QueryCtx, r: Doc<"borrowRequests">) {
  const t = await ctx.db.get(r.toolId),
    borrower = await ctx.db.get(r.borrowerId),
    lender = await ctx.db.get(r.lenderId);
  return {
    _id: r._id,
    toolName: t?.name || "Archived tool",
    borrower: borrower?.displayName || "Neighbor",
    lender: lender?.displayName || "Neighbor",
    startDate: r.startDate,
    endDate: r.endDate,
    status: r.status,
  };
}
export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const u = await requireUser(ctx);
    return Promise.all(
      (
        await ctx.db
          .query("borrowRequests")
          .withIndex("by_borrower", (q) => q.eq("borrowerId", u._id))
          .order("desc")
          .take(100)
      ).map((r) => view(ctx, r)),
    );
  },
});
export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const u = await requireUser(ctx);
    return Promise.all(
      (
        await ctx.db
          .query("borrowRequests")
          .withIndex("by_lender", (q) => q.eq("lenderId", u._id))
          .order("desc")
          .take(100)
      ).map((r) => view(ctx, r)),
    );
  },
});
