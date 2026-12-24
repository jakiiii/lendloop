import {
  internalMutation,
  internalAction,
  internalQuery,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { sign } from "./lib/signing";
import { fail } from "./lib/access";
export const acceptNonce = internalMutation({
  args: { nonce: v.string() },
  handler: async (ctx, a) => {
    if (
      await ctx.db
        .query("integrationNonces")
        .withIndex("by_nonce", (q) => q.eq("nonce", a.nonce))
        .unique()
    )
      return false;
    await ctx.db.insert("integrationNonces", {
      nonce: a.nonce,
      expiresAt: Date.now() + 600000,
    });
    return true;
  },
});
export const cleanNonces = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db
      .query("integrationNonces")
      .withIndex("by_expiry", (q) => q.lt("expiresAt", Date.now()))
      .take(500);
    for (const n of old) await ctx.db.delete(n._id);
  },
});
export const beginAttempt = internalMutation({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, a) => {
    const e = await ctx.db.get(a.eventId);
    if (
      !e ||
      e.status !== "pending" ||
      e.attempts >= 5 ||
      (e.nextAttemptAt ?? 0) > Date.now() ||
      (e.attempts > 0 && Date.now() - e.updatedAt < 10000)
    )
      return null;
    await ctx.db.patch(e._id, {
      attempts: e.attempts + 1,
      updatedAt: Date.now(),
    });
    return { ...e, attempts: e.attempts + 1 };
  },
});
export const recordEventResult = internalMutation({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, a) => {
    const e = await ctx.db.get(a.eventId);
    if (!e) return fail("Unknown event.");
    const existing = await ctx.db
      .query("notifications")
      .withIndex("by_event", (q) => q.eq("eventId", a.eventId))
      .unique();
    if (!existing)
      await ctx.db.insert("notifications", {
        eventId: a.eventId,
        recipientId: e.recipientId,
        type: e.type,
        createdAt: Date.now(),
      });
    if (e.status !== "delivered")
      await ctx.db.patch(e._id, {
        status: "delivered",
        updatedAt: Date.now(),
        nextAttemptAt: undefined,
        error: undefined,
      });
    return { ok: true, duplicate: !!existing };
  },
});
export const failEvent = internalMutation({
  args: { eventId: v.id("automationEvents"), retry: v.boolean() },
  handler: async (ctx, a) => {
    const e = await ctx.db.get(a.eventId);
    if (!e || e.status === "delivered") return;
    const retry = a.retry && e.attempts < 5,
      delay =
        [30000, 120000, 600000, 1800000][Math.max(0, e.attempts - 1)] ??
        1800000;
    await ctx.db.patch(e._id, {
      status: retry ? "pending" : "failed",
      updatedAt: Date.now(),
      nextAttemptAt: retry ? Date.now() + delay : undefined,
      error: retry ? "Temporary delivery failure" : "Delivery failed",
    });
    if (retry)
      await ctx.scheduler.runAfter(delay, internal.automation.dispatchEvent, {
        eventId: a.eventId,
      });
  },
});
export const dispatchEvent = internalAction({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, a) => {
    const e = await ctx.runMutation(internal.automation.beginAttempt, a);
    if (!e) return;
    const url = process.env.N8N_WEBHOOK_URL,
      secret = process.env.CONVEX_TO_N8N_SECRET;
    if (!url || !secret || secret.length < 32) {
      await ctx.runMutation(internal.automation.failEvent, {
        ...a,
        retry: false,
      });
      return;
    }
    const raw = JSON.stringify({
      eventId: String(e._id),
      eventType: e.type,
      occurredAt: new Date(e.createdAt).toISOString(),
      data: {
        requestId: String(e.requestId),
        toolName: e.toolName,
        recipientRef: String(e.recipientId),
      },
    });
    const timestamp = String(Date.now()),
      nonce = crypto.randomUUID();
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Nonce": nonce,
          "X-LendLoop-Signature": sign(
            secret,
            "POST",
            new URL(url).pathname,
            timestamp,
            nonce,
            raw,
          ),
        },
        body: raw,
      });
      if (response.ok) {
        const result = await response.json();
        if (result?.ok === true) {
          await ctx.runMutation(internal.automation.recordEventResult, a);
          return;
        }
      }
      await ctx.runMutation(internal.automation.failEvent, {
        ...a,
        retry: response.status >= 500 || response.status === 429 || response.ok,
      });
    } catch {
      await ctx.runMutation(internal.automation.failEvent, {
        ...a,
        retry: true,
      });
    }
  },
});
export const overdueLoans = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, a) => {
    const day = 86400000;
    const cutoff = Math.floor(Date.now() / day) * day;
    const result = await ctx.db
      .query("loans")
      .withIndex("by_status_dueDate", (q) =>
        q.eq("status", "active").lt("dueDate", cutoff),
      )
      .paginate({ numItems: 50, cursor: a.cursor });
    return {
      items: result.page.map((l) => ({
        loanId: l._id,
        borrowerRef: l.borrowerId,
      })),
      cursor: result.continueCursor,
      done: result.isDone,
    };
  },
});
export const claimReminder = internalMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, a) => {
    const l = await ctx.db.get(a.loanId),
      now = Date.now();
    if (!l || l.status !== "active" || l.dueDate + 86400000 > now)
      return { claimed: false };
    const day = new Date(now).toISOString().slice(0, 10);
    const key = "overdue:" + l._id + ":" + day;
    const r = await ctx.db
      .query("reminders")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (
      r?.status === "sent" ||
      (r?.status === "claimed" && now - r.updatedAt < 300000)
    )
      return { claimed: false };
    if (r) {
      await ctx.db.patch(r._id, { status: "claimed", updatedAt: now });
      return { claimed: true, key };
    }
    await ctx.db.insert("reminders", {
      loanId: a.loanId,
      key,
      status: "claimed",
      createdAt: now,
      updatedAt: now,
    });
    return { claimed: true, key };
  },
});
export const recordReminder = internalMutation({
  args: { key: v.string(), sent: v.boolean() },
  handler: async (ctx, a) => {
    const r = await ctx.db
      .query("reminders")
      .withIndex("by_key", (q) => q.eq("key", a.key))
      .unique();
    if (!r) return fail("Reminder not claimed.");
    if (r.status === "sent") return { ok: true, duplicate: true };
    const l = await ctx.db.get(r.loanId);
    if (!l || l.status !== "active") {
      await ctx.db.patch(r._id, { status: "failed", updatedAt: Date.now() });
      return { ok: false, skipped: true };
    }
    await ctx.db.patch(r._id, {
      status: a.sent ? "sent" : "failed",
      updatedAt: Date.now(),
    });
    return { ok: true, duplicate: false };
  },
});

export const recoverPending = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db
      .query("automationEvents")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .take(100);
    for (const e of rows) {
      if (now - e.updatedAt < 120000 || (e.nextAttemptAt ?? 0) > now) continue;
      if (e.attempts >= 5) {
        await ctx.db.patch(e._id, {
          status: "failed",
          updatedAt: now,
          error: "Delivery interrupted",
        });
      } else
        await ctx.scheduler.runAfter(0, internal.automation.dispatchEvent, {
          eventId: e._id,
        });
    }
  },
});
