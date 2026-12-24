import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
export const seed = internalMutation({
  args: { lender: v.string(), borrower: v.string(), admin: v.string() },
  handler: async (ctx, a) => {
    const now = Date.now(),
      day = 86400000,
      today = Math.floor(now / day) * day;
    async function user(
      identitySubject: string,
      displayName: string,
      role: "user" | "admin",
    ) {
      const old = await ctx.db
        .query("users")
        .withIndex("by_identitySubject", (q) =>
          q.eq("identitySubject", identitySubject),
        )
        .unique();
      if (old) {
        if (role === "admin") await ctx.db.patch(old._id, { role });
        return old._id;
      }
      return ctx.db.insert("users", {
        identitySubject,
        displayName,
        role,
        isTrustedLender: role === "user" && displayName === "Jaki Lender",
        createdAt: now,
        updatedAt: now,
      });
    }
    const lender = await user(a.lender, "Jaki Lender", "user"),
      borrower = await user(a.borrower, "Jaki Borrower", "user");
    await user(a.admin, "Jaki Admin", "admin");
    const existing = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", lender))
      .collect();
    let inserted = 0;
    for (const [name, category, description] of [
      [
        "Cordless drill",
        "Power tools",
        "Compact drill with a battery and bit set.",
      ],
      ["Garden shears", "Garden", "Clean pruning shears for your garden."],
      [
        "Camping lantern",
        "Camping",
        "Portable LED lantern with a rechargeable battery.",
      ],
      [
        "Socket wrench set",
        "Hand tools",
        "Metric sockets for everyday household jobs.",
      ],
      ["Stand mixer", "Kitchen", "Great for baking bread or batch cooking."],
      ["Tile cutter", "Other", "Manual cutter for small tiling projects."],
    ] as const) {
      if (!existing.some((t) => t.name === name)) {
        await ctx.db.insert("tools", {
          ownerId: lender,
          name,
          category,
          condition: "Good",
          description,
          status: "active",
          createdAt: now,
          updatedAt: now,
        });
        inserted++;
      }
    }
    const old = existing.find((t) => t.name === "Demo overdue rake");
    let loanCreated = false;
    if (!old) {
      const toolId = await ctx.db.insert("tools", {
        name: "Demo overdue rake",
        category: "Garden",
        condition: "Good",
        description: "Synthetic overdue-reminder fixture.",
        ownerId: lender,
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
      const requestId = await ctx.db.insert("borrowRequests", {
        toolId,
        borrowerId: borrower,
        lenderId: lender,
        startDate: today - 5 * day,
        endDate: today - 2 * day,
        status: "approved",
        createdAt: today - 5 * day,
        updatedAt: today - 5 * day,
        respondedAt: today - 5 * day,
      });
      await ctx.db.insert("loans", {
        requestId,
        toolId,
        borrowerId: borrower,
        lenderId: lender,
        startDate: today - 5 * day,
        dueDate: today - 2 * day,
        status: "active",
        createdAt: today - 5 * day,
        updatedAt: today - 5 * day,
      });
      loanCreated = true;
    }
    return { inserted, loanCreated };
  },
});

/** Remove a single, empty synthetic smoke-test profile only; never cascade. */
export const removeSmokeProfile = internalMutation({
  args: { identitySubject: v.string() },
  handler: async (ctx, a) => {
    const u = await ctx.db
      .query("users")
      .withIndex("by_identitySubject", (q) =>
        q.eq("identitySubject", a.identitySubject),
      )
      .unique();
    if (!u) return { removed: false };
    if (u.role !== "user" || u.displayName !== "Neighbor")
      throw Error("Not an empty smoke-test profile.");
    const owned = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", u._id))
      .first();
    const borrower = await ctx.db
      .query("borrowRequests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", u._id))
      .first();
    const lender = await ctx.db
      .query("borrowRequests")
      .withIndex("by_lender", (q) => q.eq("lenderId", u._id))
      .first();
    if (owned || borrower || lender) throw Error("Profile has linked data.");
    await ctx.db.delete(u._id);
    return { removed: true };
  },
});
