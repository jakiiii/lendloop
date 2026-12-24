if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"))
  throw Error("Use a development Clerk instance only.");
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from "node:fs";
const path = "backup/credential.txt";
mkdirSync("backup", { recursive: true, mode: 0o700 });
let previous = "";
try {
  previous = readFileSync(path, "utf8");
} catch {}
if (previous.includes("Clerk demo users:")) {
  console.log("Demo credentials already exist; not recreating.");
  process.exit(0);
}
const password = () => randomBytes(18).toString("base64url") + "Aa1!";
let out =
  "LendLoop local development credentials (not production)\nClerk demo users:\n";
const headers = {
  Authorization: "Bearer " + process.env.CLERK_SECRET_KEY,
  "Content-Type": "application/json",
};
for (const role of ["lender", "borrower", "admin"]) {
  const email = "jaki." + role + "+clerk_test@example.com",
    pw = password();
  const r = await fetch("https://api.clerk.com/v1/users", {
    method: "POST",
    headers,
    body: JSON.stringify({
      email_address: [email],
      password: pw,
      first_name: "Jaki",
      last_name: role[0].toUpperCase() + role.slice(1),
    }),
  });
  if (!r.ok) {
    const e = await r.json();
    console.error(
      "User provisioning failed",
      role,
      r.status,
      e.errors?.map((x) => x.code),
    );
    continue;
  }
  const u = await r.json();
  out +=
    role.toUpperCase() +
    ": " +
    email +
    "\nPassword: " +
    pw +
    "\nClerk user ID: " +
    u.id +
    "\n\n";
  console.log(role, "created", r.status);
  writeFileSync(path, out, { mode: 0o600 });
  chmodSync(path, 0o600);
}
const email = "jaki.admin@lendloop.example",
  pw = password();
const r = await fetch("http://127.0.0.1:5688/rest/owner/setup", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email,
    firstName: "Jaki",
    lastName: "Admin",
    password: pw,
  }),
});
console.log("n8n owner setup HTTP", r.status);
if (r.ok) out += "n8n owner: " + email + "\nPassword: " + pw + "\n\n";
out +=
  "Clerk and automation secrets: .env (private, git ignored).\nConvex local deployment: .env.local (private; CLI admin key maintained by local Convex).\n";
writeFileSync(path, out, { mode: 0o600 });
chmodSync(path, 0o600);
