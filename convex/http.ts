import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verify } from "./lib/signing";
import { z } from "zod";
const http = httpRouter();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
import type { ActionCtx } from "./_generated/server";
async function authorized(ctx: ActionCtx, req: Request) {
  const raw = await req.text(),
    url = new URL(req.url),
    secret = process.env.N8N_TO_CONVEX_SECRET ?? "",
    timestamp = req.headers.get("X-LendLoop-Timestamp") ?? "",
    nonce = req.headers.get("X-LendLoop-Nonce") ?? "",
    sig = req.headers.get("X-LendLoop-Signature") ?? "";
  if (
    raw.length > 16384 ||
    !verify(
      secret,
      req.method,
      url.pathname + url.search,
      timestamp,
      nonce,
      raw,
      sig,
    )
  )
    return null;
  if (!(await ctx.runMutation(internal.automation.acceptNonce, { nonce })))
    return null;
  return { raw, url };
}
http.route({
  path: "/automation/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const a = await authorized(ctx, req);
    if (!a) return json({ error: "Unauthorized" }, 401);
    try {
      return json(
        await ctx.runQuery(internal.automation.overdueLoans, {
          cursor: a.url.searchParams.get("cursor"),
        }),
      );
    } catch {
      return json({ error: "Invalid cursor" }, 400);
    }
  }),
});
http.route({
  path: "/automation/reminders/claim",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const a = await authorized(ctx, req);
    if (!a) return json({ error: "Unauthorized" }, 401);
    try {
      const input = z
        .object({ loanId: z.string().min(1) })
        .strict()
        .parse(JSON.parse(a.raw));
      return json(
        await ctx.runMutation(internal.automation.claimReminder, {
          loanId: input.loanId as never,
        }),
      );
    } catch {
      return json({ error: "Invalid reminder request" }, 400);
    }
  }),
});
http.route({
  path: "/automation/reminders/result",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const a = await authorized(ctx, req);
    if (!a) return json({ error: "Unauthorized" }, 401);
    try {
      const input = z
        .object({ key: z.string().max(256), sent: z.boolean() })
        .strict()
        .parse(JSON.parse(a.raw));
      return json(
        await ctx.runMutation(internal.automation.recordReminder, input),
      );
    } catch {
      return json({ error: "Invalid reminder result" }, 400);
    }
  }),
});
http.route({
  path: "/automation/events/result",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const a = await authorized(ctx, req);
    if (!a) return json({ error: "Unauthorized" }, 401);
    try {
      const input = z
        .object({
          eventId: z.string().min(1),
          sourceNonce: z.string().regex(/^[0-9a-zA-Z-]{16,100}$/),
        })
        .strict()
        .parse(JSON.parse(a.raw));
      if (
        !(await ctx.runMutation(internal.automation.acceptNonce, {
          nonce: "outbound:" + input.sourceNonce,
        }))
      )
        return json({ error: "Replay rejected" }, 409);
      return json(
        await ctx.runMutation(internal.automation.recordEventResult, {
          eventId: input.eventId as never,
        }),
      );
    } catch {
      return json({ error: "Invalid event result" }, 400);
    }
  }),
});
export default http;
