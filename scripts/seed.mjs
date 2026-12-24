import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (!process.env.CONVEX_DEPLOYMENT?.startsWith("anonymous:"))
  throw Error("Seed restricted to local anonymous Convex deployment");
const creds = readFileSync("backup/credential.txt", "utf8"),
  ids = {};
for (const role of ["lender", "borrower", "admin"]) {
  const m = creds.match(
    new RegExp(
      role.toUpperCase() +
        ": [^\\n]+\\nPassword: [^\\n]+\\nClerk user ID: ([^\\n]+)",
    ),
  );
  if (!m) throw Error("Missing synthetic user " + role);
  ids[role] = process.env.CLERK_JWT_ISSUER_DOMAIN + "|" + m[1];
}
console.log(
  execFileSync("npx", ["convex", "run", "demo:seed", JSON.stringify(ids)], {
    encoding: "utf8",
  }).trim(),
);
