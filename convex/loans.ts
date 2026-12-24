import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requireUser, requireAdmin, fail } from "./lib/access";
async function view(ctx: QueryCtx, l: Doc<"loans">) {
  const t = await ctx.db.get(l.toolId),
    b = await ctx.db.get(l.borrowerId),
    owner = await ctx.db.get(l.lenderId);
  const reminders = await ctx.db
    .query("reminders")
    .withIndex("by_loan", (q) => q.eq("loanId", l._id))
    .order("desc")
    .take(5);
  return {
    _id: l._id,
    toolName: t?.name || "Archived tool",
    borrower: b?.displayName || "Neighbor",
    lender: owner?.displayName || "Neighbor",
    startDate: l.startDate,
    dueDate: l.dueDate,
    status: l.status,
    overdue: l.status === "active" && l.dueDate + 86400000 <= Date.now(),
    returnedAt: l.returnedAt,
    activity: reminders.map((r) => ({
      status: r.status,
      updatedAt: r.updatedAt,
    })),
  };
}
export const listMyLoans = query({
  args: {},
  handler: async (ctx) => {
    const u = await requireUser(ctx);
    const a = await ctx.db
        .query("loans")
        .withIndex("by_borrower", (q) => q.eq("borrowerId", u._id))
        .take(100),
      b = await ctx.db
        .query("loans")
        .withIndex("by_lender", (q) => q.eq("lenderId", u._id))
        .take(100);
    return Promise.all([...a, ...b].map((l) => view(ctx, l)));
  },
});
export const getLoanDetails = query({
  args: { id: v.id("loans") },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx),
      l = await ctx.db.get(a.id);
    if (
      !l ||
      (u.role !== "admin" && l.borrowerId !== u._id && l.lenderId !== u._id)
    )
      return fail("Loan unavailable.");
    return view(ctx, l);
  },
});
export const markReturned = mutation({
  args: { id: v.id("loans") },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx),
      l = await ctx.db.get(a.id);
    if (!l || (l.lenderId !== u._id && l.borrowerId !== u._id))
      return fail("Loan unavailable.");
    if (l.status !== "active") return fail("Already returned.");
    const now = Date.now();
    await ctx.db.patch(a.id, {
      status: "returned",
      returnedAt: now,
      updatedAt: now,
    });
    await ctx.db.insert("auditLogs", {
      actorId: u._id,
      action: "loan.return",
      resource: String(l._id),
      createdAt: now,
    });
  },
});
export const listAllLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return Promise.all(
      (await ctx.db.query("loans").order("desc").take(100)).map((l) =>
        view(ctx, l),
      ),
    );
  },
});

export const listAllLoansPage = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, a) => {
    await requireAdmin(ctx);
    const rows = await ctx.db
      .query("loans")
      .order("desc")
      .paginate(a.paginationOpts);
    return {
      ...rows,
      page: await Promise.all(rows.page.map((l) => view(ctx, l))),
    };
  },
});
