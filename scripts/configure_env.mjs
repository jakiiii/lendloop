import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { randomBytes } from "node:crypto";
const parse = (file) =>
  Object.fromEntries(
    (existsSync(file) ? readFileSync(file, "utf8") : "")
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_][A-Z0-9_]*=/.test(line))
      .map((line) => {
        const i = line.indexOf("=");
        return [
          line.slice(0, i),
          line.slice(i + 1).replace(/^["']|["']$/g, ""),
        ];
      }),
  );
const env = { ...parse(".env"), ...parse(".env.local") };
if (!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !env.CLERK_SECRET_KEY)
  throw Error(
    "Set Clerk development keys or run the Clerk CLI accountless initialization first.",
  );
const issuer =
  "https://" +
  Buffer.from(
    env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.split("_").slice(2).join("_"),
    "base64",
  )
    .toString()
    .replace(/\$$/, "");
if (!issuer.endsWith(".clerk.accounts.dev") && !env.CLERK_JWT_ISSUER_DOMAIN)
  throw Error("Set the verified Clerk issuer domain.");
env.CLERK_JWT_ISSUER_DOMAIN ??= issuer;
for (const key of [
  "CONVEX_TO_N8N_SECRET",
  "N8N_TO_CONVEX_SECRET",
  "N8N_ENCRYPTION_KEY",
])
  env[key] ||= randomBytes(32).toString("hex");
Object.assign(env, {
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: "/sign-in",
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: "/sign-up",
  NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL: "/dashboard",
  NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL: "/dashboard",
  N8N_WEBHOOK_URL:
    "http://127.0.0.1:5688/webhook/lendloop/request-notification",
});
for (const file of [".env", ".env.local"]) {
  writeFileSync(
    file,
    Object.entries(env)
      .map(([k, v]) => k + "=" + v)
      .join("\n") + "\n",
    { mode: 0o600 },
  );
  chmodSync(file, 0o600);
}
const headers = {
  Authorization: "Bearer " + env.CLERK_SECRET_KEY,
  "Content-Type": "application/json",
};
const r = await fetch("https://api.clerk.com/v1/jwt_templates", { headers });
if (!r.ok) throw Error("Clerk JWT template inspection failed: " + r.status);
const data = await r.json(),
  list = Array.isArray(data) ? data : data.data || [];
if (!list.find((t) => t.name === "convex")) {
  const created = await fetch("https://api.clerk.com/v1/jwt_templates", {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "convex",
      claims: { aud: "convex", name: "{{user.full_name}}" },
      lifetime: 60,
      allowed_clock_skew: 5,
    }),
  });
  if (!created.ok)
    throw Error("Could not create Convex JWT template: " + created.status);
}
console.log(
  "Local environment and Clerk JWT template configured; no secrets printed.",
);
