import { LoanDateRange } from "../domain/loanDateRange";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import { ConvexError } from "convex/values";
export const fail = (message: string): never => {
  throw new ConvexError(message);
};
export async function current(ctx: QueryCtx | MutationCtx) {
  const id = await ctx.auth.getUserIdentity();
  if (!id) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_identitySubject", (q) =>
      q.eq("identitySubject", id.tokenIdentifier),
    )
    .unique();
}
export async function requireUser(ctx: QueryCtx | MutationCtx) {
  return (await current(ctx)) ?? fail("Sign in and initialize your profile.");
}
export async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const user = await requireUser(ctx);
  if (user.role !== "admin") fail("Admin access required.");
  return user;
}
export function bounded(s: string, min: number, max: number) {
  const t = s.trim();
  if (t.length < min || t.length > max) fail("Invalid text length.");
  return t;
}
export function validDates(start: number, end: number, now = Date.now()) {
  try {
    return LoanDateRange.requested(start, end, now);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Invalid dates.");
  }
}
export const overlaps = LoanDateRange.overlaps;
