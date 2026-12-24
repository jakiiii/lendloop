import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const shell = (cmd, args) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
const inline = (query) =>
  JSON.parse(shell("npx", ["convex", "run", "--inline-query", query]));
const run = (fn, args, identity) =>
  JSON.parse(
    shell("npx", [
      "convex",
      "run",
      fn,
      JSON.stringify(args),
      "--identity",
      JSON.stringify(identity),
    ]),
  );
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
if (!process.env.CONVEX_DEPLOYMENT?.startsWith("anonymous:"))
  throw Error("Local synthetic QA only");
const id = readFileSync("backup/credential.txt", "utf8").match(
  /BORROWER: [^\n]+\nPassword: [^\n]+\nClerk user ID: ([^\n]+)/,
)[1];
const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN,
  identity = { subject: id, issuer, tokenIdentifier: issuer + "|" + id };
const toolId = inline(
  'return (await ctx.db.query("tools").filter(q=>q.eq(q.field("name"),"Cordless drill")).first())._id',
);
const date = (Math.floor(Date.now() / 86400000) + 14) * 86400000;
let requestId;
try {
  shell("docker", ["compose", "stop", "n8n"]);
  requestId = run(
    "requests:createRequest",
    { toolId, startDate: date, endDate: date },
    identity,
  );
  const get = () =>
    inline(
      'return (await ctx.db.query("automationEvents").collect()).filter(e=>e.requestId===' +
        JSON.stringify(requestId) +
        ").map(e=>({status:e.status,attempts:e.attempts}))",
    )[0];
  let before;
  for (let i = 0; i < 20; i++) {
    before = get();
    if (before?.attempts >= 1) break;
    await sleep(500);
  }
  if (before?.status !== "pending" || before.attempts !== 1)
    throw Error("Expected durable pending event after outage");
  console.log("Outage: pending, attempt 1; business record saved.");
  shell("docker", ["compose", "start", "n8n"]);
  let after;
  for (let i = 0; i < 55; i++) {
    after = get();
    if (after?.status === "delivered") break;
    await sleep(1000);
  }
  if (after?.status !== "delivered" || after.attempts < 2)
    throw Error("Retry not confirmed");
  console.log("Recovery: delivered, attempts=" + after.attempts);
} finally {
  shell("docker", ["compose", "start", "n8n"]);
  if (requestId) {
    shell("npx", [
      "convex",
      "run",
      "requests:cancelRequest",
      JSON.stringify({ id: requestId }),
      "--identity",
      JSON.stringify(identity),
    ]);
  }
}
