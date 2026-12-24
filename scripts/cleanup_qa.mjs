import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
if (!process.env.CONVEX_DEPLOYMENT?.startsWith("anonymous:"))
  throw Error("Local QA cleanup only");
const cli = (args) =>
  execFileSync("npx", ["convex", "run", ...args], {
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
  }).trim();
const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN;
const admin = readFileSync("backup/credential.txt", "utf8").match(
  /ADMIN: [^\n]+\nPassword: [^\n]+\nClerk user ID: ([^\n]+)/,
)[1];
const identity = {
  subject: admin,
  issuer,
  tokenIdentifier: issuer + "|" + admin,
};
const rows = JSON.parse(
  cli([
    "--inline-query",
    'return (await ctx.db.query("tools").collect()).filter(t=>t.status==="active"&&/^QA drill [0-9]+$/.test(t.name)).map(t=>({_id:t._id,name:t.name}))',
  ]),
);
for (const t of rows) {
  cli([
    "tools:removeListing",
    JSON.stringify({ id: t._id }),
    "--identity",
    JSON.stringify(identity),
  ]);
}
console.log("Archived synthetic unfinished QA listings:", rows.length);
const profiles = JSON.parse(
  cli([
    "--inline-query",
    'return (await ctx.db.query("users").collect()).filter(u=>u.displayName==="Neighbor"&&u.role==="user").map(u=>u.identitySubject)',
  ]),
);
for (const sub of profiles) {
  const id = sub.split("|").at(-1);
  const r = await fetch("https://api.clerk.com/v1/users/" + id, {
    headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY },
  });
  // Only remove an empty demo profile if its Clerk test account has been deleted.
  if (r.status === 404) {
    cli(["demo:removeSmokeProfile", JSON.stringify({ identitySubject: sub })]);
    console.log("Cleaned deleted test-account profile.");
  }
}
