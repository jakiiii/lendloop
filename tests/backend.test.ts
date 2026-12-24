import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { sign, verify } from "../convex/lib/signing";
import { overlaps, validDates } from "../convex/lib/access";
const modules = import.meta.glob("../convex/**/*.ts");
const day = 86400000;
const tomorrow = () => Math.floor(Date.now() / day) * day + day;
const fields = {
  name: "Cordless drill",
  category: "Power tools" as const,
  condition: "Good" as const,
  description: "A reliable drill with a case.",
};
async function fixture() {
  const t = convexTest(schema, modules);
  const lender = t.withIdentity({
      subject: "lender",
      issuer: "https://test.example",
      name: "Lender",
    }),
    borrower = t.withIdentity({
      subject: "borrower",
      issuer: "https://test.example",
      name: "Borrower",
    }),
    other = t.withIdentity({
      subject: "other",
      issuer: "https://test.example",
      name: "Other",
    });
  const lid = await lender.mutation(api.users.ensureCurrentUser, {}),
    bid = await borrower.mutation(api.users.ensureCurrentUser, {}),
    oid = await other.mutation(api.users.ensureCurrentUser, {});
  const toolId = await lender.mutation(api.tools.createTool, fields);
  const request = () =>
    borrower.mutation(api.requests.createRequest, {
      toolId,
      startDate: tomorrow(),
      endDate: tomorrow() + day,
    });
  return { t, lender, borrower, other, lid, bid, oid, toolId, request };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
describe("identity and catalog", () => {
  it("rejects anonymous writes", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.tools.createTool, fields)).rejects.toThrow();
  });
  it("provisions a normal role only and idempotently", async () => {
    const { lender, lid } = await fixture();
    expect(await lender.mutation(api.users.ensureCurrentUser, {})).toBe(lid);
    expect((await lender.query(api.users.getCurrentUser))?.role).toBe("user");
  });
  it("public projection contains exactly name and category", async () => {
    const { t } = await fixture();
    expect(await t.query(api.tools.listPublicTools)).toEqual([
      { name: fields.name, category: fields.category },
    ]);
  });
  it("rejects invalid tool data and non-owner update/deletion", async () => {
    const { lender, borrower, toolId } = await fixture();
    await expect(
      lender.mutation(api.tools.createTool, { ...fields, name: "" }),
    ).rejects.toThrow();
    await expect(
      borrower.mutation(api.tools.updateTool, { id: toolId, ...fields }),
    ).rejects.toThrow();
    await expect(
      borrower.mutation(api.tools.deleteTool, { id: toolId }),
    ).rejects.toThrow();
  });
  it("allows own edit and category filter", async () => {
    const { lender, borrower, toolId } = await fixture();
    await lender.mutation(api.tools.updateTool, {
      id: toolId,
      ...fields,
      name: "New drill",
    });
    expect(
      (
        await borrower.query(api.tools.listTools, { category: "Power tools" })
      )[0].name,
    ).toBe("New drill");
    expect(
      await borrower.query(api.tools.listTools, { category: "Garden" }),
    ).toEqual([]);
  });
  it("archives own listing", async () => {
    const { lender, t, toolId } = await fixture();
    await lender.mutation(api.tools.deleteTool, { id: toolId });
    expect(await t.query(api.tools.listPublicTools)).toEqual([]);
  });
});
describe("requests and loans", () => {
  it("validates dates and self-borrow", async () => {
    const { lender, borrower, toolId } = await fixture();
    await expect(
      lender.mutation(api.requests.createRequest, {
        toolId,
        startDate: tomorrow(),
        endDate: tomorrow(),
      }),
    ).rejects.toThrow();
    await expect(
      borrower.mutation(api.requests.createRequest, {
        toolId,
        startDate: tomorrow(),
        endDate: tomorrow() - day,
      }),
    ).rejects.toThrow();
  });
  it("creates request and outbox atomically", async () => {
    const { t, request } = await fixture();
    const id = await request();
    const rows = await t.run((ctx) =>
      ctx.db.query("automationEvents").collect(),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].requestId).toBe(id);
  });
  it("rejects non-owner approval and protects private queries", async () => {
    const { request, other } = await fixture();
    const id = await request();
    await expect(
      other.mutation(api.requests.approveRequest, { id }),
    ).rejects.toThrow();
    expect(await other.query(api.requests.listIncomingRequests)).toHaveLength(
      0,
    );
  });
  it("declines without loan and rejects duplicate transition", async () => {
    const { request, lender, t } = await fixture();
    const id = await request();
    await lender.mutation(api.requests.declineRequest, { id });
    await expect(
      lender.mutation(api.requests.approveRequest, { id }),
    ).rejects.toThrow();
    expect(await t.run((ctx) => ctx.db.query("loans").collect())).toHaveLength(
      0,
    );
  });
  it("creates one loan, rejects duplicate approval", async () => {
    const { request, lender, t } = await fixture();
    const id = await request();
    await lender.mutation(api.requests.approveRequest, { id });
    await expect(
      lender.mutation(api.requests.approveRequest, { id }),
    ).rejects.toThrow();
    expect(await t.run((ctx) => ctx.db.query("loans").collect())).toHaveLength(
      1,
    );
  });
  it("prevents concurrent overlapping approvals", async () => {
    const { request, other, lender, t, toolId } = await fixture();
    const one = await request(),
      two = await other.mutation(api.requests.createRequest, {
        toolId,
        startDate: tomorrow(),
        endDate: tomorrow() + day,
      });
    const outcomes = await Promise.allSettled([
      lender.mutation(api.requests.approveRequest, { id: one }),
      lender.mutation(api.requests.approveRequest, { id: two }),
    ]);
    expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await t.run((ctx) => ctx.db.query("loans").collect())).toHaveLength(
      1,
    );
  });
  it("prevents archive with active loan, protects loan details, returns loan", async () => {
    const { lender, borrower, other, request, toolId } = await fixture();
    await lender.mutation(api.requests.approveRequest, { id: await request() });
    const loan = (await borrower.query(api.loans.listMyLoans))[0];
    await expect(
      other.query(api.loans.getLoanDetails, { id: loan._id }),
    ).rejects.toThrow();
    await expect(
      lender.mutation(api.tools.deleteTool, { id: toolId }),
    ).rejects.toThrow();
    await borrower.mutation(api.loans.markReturned, { id: loan._id });
    expect((await lender.query(api.loans.listMyLoans))[0].status).toBe(
      "returned",
    );
  });
  it("allows borrower cancellation only", async () => {
    const { borrower, other, request } = await fixture();
    const id = await request();
    await expect(
      other.mutation(api.requests.cancelRequest, { id }),
    ).rejects.toThrow();
    await borrower.mutation(api.requests.cancelRequest, { id });
    expect((await borrower.query(api.requests.listMyRequests))[0].status).toBe(
      "cancelled",
    );
  });
});
describe("admin & automation", () => {
  it("enforces admin and trusted status", async () => {
    const { t, other, lender, oid, lid } = await fixture();
    await expect(
      other.mutation(api.admin.setTrustedLender, { id: lid, trusted: true }),
    ).rejects.toThrow();
    const identity = await t.run(
      async (ctx) => (await ctx.db.get(oid))!.identitySubject,
    );
    await t.mutation(internal.users.bootstrapAdmin, {
      identitySubject: identity,
    });
    await other.mutation(api.admin.setTrustedLender, {
      id: lid,
      trusted: true,
    });
    expect(
      (await lender.query(api.users.getCurrentUser))?.isTrustedLender,
    ).toBe(true);
  });
  it("idempotent event result and replay guard", async () => {
    const { t, request } = await fixture();
    await request();
    const [e] = await t.run((ctx) =>
      ctx.db.query("automationEvents").collect(),
    );
    await t.mutation(internal.automation.recordEventResult, { eventId: e._id });
    await t.mutation(internal.automation.recordEventResult, { eventId: e._id });
    expect(
      await t.run((ctx) => ctx.db.query("notifications").collect()),
    ).toHaveLength(1);
    expect(
      await t.mutation(internal.automation.acceptNonce, { nonce: "nonce" }),
    ).toBe(true);
    expect(
      await t.mutation(internal.automation.acceptNonce, { nonce: "nonce" }),
    ).toBe(false);
  });
  it("reminders are daily idempotent and returned loans skipped", async () => {
    const { t, lid, bid, toolId, request, borrower } = await fixture();
    const id = await request();
    const loanId = await t.run((ctx) =>
      ctx.db.insert("loans", {
        requestId: id,
        toolId,
        lenderId: lid,
        borrowerId: bid,
        startDate: tomorrow() - day * 10,
        dueDate: tomorrow() - day * 2,
        status: "active",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }),
    );
    const r = await t.mutation(internal.automation.claimReminder, { loanId });
    expect(r.claimed).toBe(true);
    expect(
      (await t.mutation(internal.automation.claimReminder, { loanId })).claimed,
    ).toBe(false);
    await t.mutation(internal.automation.recordReminder, {
      key: r.key!,
      sent: true,
    });
    expect(
      (
        await t.mutation(internal.automation.recordReminder, {
          key: r.key!,
          sent: true,
        })
      ).duplicate,
    ).toBe(true);
    await borrower.mutation(api.loans.markReturned, { id: loanId });
    expect(
      (await t.mutation(internal.automation.claimReminder, { loanId })).claimed,
    ).toBe(false);
  });
});
describe("signatures and dates", () => {
  it("binds signature to method, path, nonce and exact body", () => {
    const secret = "a".repeat(64),
      t = String(Date.now()),
      n = "abc123abc123abcd",
      body = '{"x":1}',
      sig = sign(secret, "POST", "/x", t, n, body);
    expect(verify(secret, "POST", "/x", t, n, body, sig)).toBe(true);
    expect(verify(secret, "GET", "/x", t, n, body, sig)).toBe(false);
    expect(verify(secret, "POST", "/x", t, n, '{"x":2}', sig)).toBe(false);
    expect(verify(secret, "POST", "/y", t, n, body, sig)).toBe(false);
    expect(
      verify(secret, "POST", "/x", t, n, body, sig, Date.now() + 301000),
    ).toBe(false);
  });
  it("rejects invalid dates and detects inclusive overlap", () => {
    expect(overlaps(0, 10, 10, 20)).toBe(true);
    expect(overlaps(0, 9, 10, 20)).toBe(false);
    expect(() => validDates(1, 2)).toThrow();
  });
});

describe("integration failure and access boundaries", () => {
  it("rejects unsigned and replayed HTTP requests", async () => {
    const { t } = await fixture();
    const secret = "c".repeat(64);
    vi.stubEnv("N8N_TO_CONVEX_SECRET", secret);
    const path = "/automation/overdue-loans",
      timestamp = String(Date.now()),
      nonce = "test-nonce-123456789";
    const headers = {
      "X-LendLoop-Timestamp": timestamp,
      "X-LendLoop-Nonce": nonce,
      "X-LendLoop-Signature": sign(secret, "GET", path, timestamp, nonce, ""),
    };
    expect((await t.fetch(path)).status).toBe(401);
    expect((await t.fetch(path, { headers })).status).toBe(200);
    expect((await t.fetch(path, { headers })).status).toBe(401);
    vi.unstubAllEnvs();
  });
  it("persists approval even when automation is temporarily unavailable", async () => {
    const { t, request, lender } = await fixture();
    const id = await request();
    await lender.mutation(api.requests.approveRequest, { id });
    const [event] = await t.run((ctx) =>
      ctx.db.query("automationEvents").collect(),
    );
    await t.mutation(internal.automation.beginAttempt, { eventId: event._id });
    await t.mutation(internal.automation.failEvent, {
      eventId: event._id,
      retry: true,
    });
    const saved = await t.run((ctx) => ctx.db.get(event._id));
    expect(saved?.status).toBe("pending");
    expect(saved?.attempts).toBe(1);
    expect(saved?.nextAttemptAt).toBeGreaterThan(Date.now());
    expect(await t.run((ctx) => ctx.db.query("loans").collect())).toHaveLength(
      1,
    );
  });
  it("exposes permanent failures and avoids re-delivery after success", async () => {
    const { t, request } = await fixture();
    await request();
    const [event] = await t.run((ctx) =>
      ctx.db.query("automationEvents").collect(),
    );
    await t.mutation(internal.automation.beginAttempt, { eventId: event._id });
    await t.mutation(internal.automation.failEvent, {
      eventId: event._id,
      retry: false,
    });
    expect((await t.run((ctx) => ctx.db.get(event._id)))?.status).toBe(
      "failed",
    );
    expect(
      await t.mutation(internal.automation.beginAttempt, {
        eventId: event._id,
      }),
    ).toBeNull();
    await t.mutation(internal.automation.recordEventResult, {
      eventId: event._id,
    });
    expect((await t.run((ctx) => ctx.db.get(event._id)))?.status).toBe(
      "delivered",
    );
  });
  it("admin archives a listing without orphaning an active loan", async () => {
    const { t, lender, borrower, other, oid, request, toolId } =
      await fixture();
    await lender.mutation(api.requests.approveRequest, { id: await request() });
    const identity = await t.run(
      async (ctx) => (await ctx.db.get(oid))!.identitySubject,
    );
    await t.mutation(internal.users.bootstrapAdmin, {
      identitySubject: identity,
    });
    await other.mutation(api.tools.removeListing, { id: toolId });
    expect(await t.query(api.tools.listPublicTools)).toEqual([]);
    const [loan] = await borrower.query(api.loans.listMyLoans);
    expect(loan.toolName).toBe(fields.name);
    await borrower.mutation(api.loans.markReturned, { id: loan._id });
  });
});

describe("paginated discovery", () => {
  it("walks cursor pages without exposing public identity", async () => {
    const { t, lender, borrower } = await fixture();
    for (const name of ["Garden spade", "Hand saw", "Cordless screwdriver"])
      await lender.mutation(api.tools.createTool, { ...fields, name });
    const a = await t.query(api.tools.listPublicToolsPage, {
      paginationOpts: { numItems: 2, cursor: null },
    });
    const b = await t.query(api.tools.listPublicToolsPage, {
      paginationOpts: { numItems: 2, cursor: a.continueCursor },
    });
    expect([...a.page, ...b.page]).toHaveLength(4);
    expect(
      [...a.page, ...b.page].every(
        (item) => Object.keys(item).sort().join(",") === "category,name",
      ),
    ).toBe(true);
    const found = await borrower.query(api.tools.listToolsPage, {
      search: "Cordless",
      category: "Power tools",
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(found.page.length).toBe(2);
  });
});
