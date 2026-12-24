import { test, expect, type Page } from "@playwright/test";
import {
  clerk,
  clerkSetup,
  setupClerkTestingToken,
} from "@clerk/testing/playwright";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const creds = readFileSync("backup/credential.txt", "utf8");
function account(role: string) {
  const m = creds.match(
    new RegExp(
      role.toUpperCase() +
        ": ([^\\n]+)\\nPassword: ([^\\n]+)\\nClerk user ID: ([^\\n]+)",
    ),
  );
  if (!m) throw Error("Missing local test account");
  return { email: m[1], password: m[2], id: m[3] };
}
async function signIn(page: Page, role: string) {
  const a = account(role);
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: a.email });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: /Hello,/ })).toBeVisible({
    timeout: 45000,
  });
}
test.beforeAll(async () => {
  await clerkSetup();
});
test("public route, anonymous protection, responsive landing", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Good neighbors/ }),
  ).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/sign-in/);
});
test("lender and borrower lifecycle with role isolation", async ({
  browser,
}) => {
  const name = "QA drill " + Date.now();
  const lender = await browser.newContext();
  const lp = await lender.newPage();
  await signIn(lp, "lender");
  await lp.getByRole("link", { name: "My listings" }).click();
  await lp.getByRole("button", { name: "Add listing" }).click();
  await lp.getByLabel("Tool name").fill(name);
  await lp
    .getByLabel("Description")
    .fill("A synthetic QA listing for browser testing.");
  await lp.getByRole("button", { name: "Save listing" }).click();
  await expect(lp.getByText(name, { exact: true })).toBeVisible();
  const borrower = await browser.newContext();
  const bp = await borrower.newPage();
  await signIn(bp, "borrower");
  await bp.getByRole("link", { name: "Browse tools" }).click();
  await bp.getByPlaceholder("Search tools…").fill(name);
  await bp
    .locator(".tool-card")
    .filter({ has: bp.getByRole("heading", { name, exact: true }) })
    .getByRole("link", { name: "View details" })
    .click();
  await bp.getByRole("button", { name: "Send request" }).click();
  await expect(bp.getByText("Request sent to the lender.")).toBeVisible();
  await lp.getByRole("link", { name: "Incoming requests" }).click();
  const row = lp.locator(".list-row").filter({ hasText: name });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row.getByText("approved")).toBeVisible();
  await bp.getByRole("link", { name: "My loans" }).click();
  const loan = bp.locator(".list-row").filter({ hasText: name });
  await expect(loan).toBeVisible();
  await loan.getByRole("button", { name: "Mark returned" }).click();
  await expect(loan.getByText("returned")).toBeVisible();
  await bp.goto("/admin");
  await expect(bp.getByText("Administrator access required.")).toBeVisible();
  await lp.goto("/my-listings");
  const listing = lp.locator(".list-row").filter({ hasText: name });
  lp.once("dialog", (d) => d.accept());
  await listing.getByRole("button", { name: "Remove" }).click();
  await expect(lp.getByText("Listing archived.")).toBeVisible();
  await lender.close();
  await borrower.close();
});
test("admin bootstrap and trust", async ({ page }) => {
  await signIn(page, "admin");
  execFileSync(
    "npx",
    [
      "convex",
      "run",
      "users:bootstrapAdmin",
      JSON.stringify({
        identitySubject:
          process.env.CLERK_JWT_ISSUER_DOMAIN + "|" + account("admin").id,
      }),
    ],
    { stdio: "pipe" },
  );
  await page.goto("/admin/users");
  await expect(
    page.getByRole("heading", { name: "Community members" }),
  ).toBeVisible();
  const lender = page.locator(".list-row").filter({ hasText: "Jaki Lender" });
  if (await lender.getByRole("button", { name: "Mark trusted" }).count())
    await lender.getByRole("button", { name: "Mark trusted" }).click();
  await expect(
    lender.getByRole("button", { name: "Remove trusted" }),
  ).toBeVisible();
});

test("real password and development email device verification", async ({
  page,
}) => {
  const a = account("lender");
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(a.email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Password", { exact: true }).fill(a.password);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const code = page.getByLabel("Enter verification code");
  await Promise.race([
    code.waitFor({ state: "visible", timeout: 12000 }),
    page
      .getByRole("heading", { name: /Hello,/ })
      .waitFor({ state: "visible", timeout: 12000 }),
  ]).catch(() => {});
  if (await code.isVisible().catch(() => false)) {
    await code.fill("424242");
    if (
      await page
        .getByRole("button", { name: "Continue", exact: true })
        .isVisible()
        .catch(() => false)
    )
      await page.getByRole("button", { name: "Continue", exact: true }).click();
  }
  await expect(page.getByRole("heading", { name: /Hello,/ })).toBeVisible({
    timeout: 45000,
  });
});

test("responsive authenticated and administration routes", async ({ page }) => {
  test.setTimeout(180000);
  await signIn(page, "admin");
  const checks = [
    ["/dashboard", "Hello,"],
    ["/tools", "Browse tools"],
    ["/my-listings", "My listings"],
    ["/my-requests", "My requests"],
    ["/incoming-requests", "Incoming requests"],
    ["/loans", "My loans"],
    ["/profile", "Profile"],
    ["/admin", "Administration"],
    ["/admin/tools", "Administration"],
    ["/admin/loans", "Administration"],
    ["/admin/users", "Administration"],
    ["/admin/automation", "Administration"],
  ];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [path, heading] of checks) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: new RegExp(heading) }).first(),
    ).toBeVisible({ timeout: 20000 });
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        path + " " + width,
      ).toBeTruthy();
    }
  }
  expect(errors).toEqual([]);
});

test("Clerk sign-up verifies email and provisions a normal user", async ({
  page,
}) => {
  const email = "lendloop-qa-" + Date.now() + "+clerk_test@example.com";
  const pw = "TestQa-" + crypto.randomUUID() + "Aa1!";
  const headers = {
    Authorization: "Bearer " + process.env.CLERK_SECRET_KEY,
    "Content-Type": "application/json",
  };
  let userId: string | undefined;
  try {
    await setupClerkTestingToken({ page });
    await page.goto("/sign-up");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(pw);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("Enter verification code").fill("424242");
    const button = page.getByRole("button", { name: "Continue", exact: true });
    if (await button.isVisible().catch(() => false)) await button.click();
    await expect(page.getByRole("heading", { name: /Hello,/ })).toBeVisible({
      timeout: 45000,
    });
    await expect(
      page.getByText("Community member", { exact: true }),
    ).toBeVisible();
    userId = await page.evaluate(
      () =>
        (window as unknown as { Clerk?: { user?: { id: string } } }).Clerk?.user
          ?.id,
    );
  } finally {
    if (!userId) {
      const r = await fetch(
        "https://api.clerk.com/v1/users?email_address=" +
          encodeURIComponent(email),
        { headers },
      );
      if (r.ok) {
        const data = await r.json();
        const users = Array.isArray(data) ? data : data.data || [];
        userId = users.length === 1 ? users[0].id : undefined;
      }
    }
    if (userId) {
      await page.close();
      execFileSync(
        "npx",
        [
          "convex",
          "run",
          "demo:removeSmokeProfile",
          JSON.stringify({
            identitySubject: process.env.CLERK_JWT_ISSUER_DOMAIN + "|" + userId,
          }),
        ],
        { stdio: "pipe" },
      );
      const r = await fetch("https://api.clerk.com/v1/users/" + userId, {
        method: "DELETE",
        headers,
      });
      expect(r.ok).toBeTruthy();
    }
  }
});
