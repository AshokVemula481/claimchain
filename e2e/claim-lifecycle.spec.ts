import { expect, test, type Page } from "@playwright/test";

async function switchRole(page: Page, role: string) {
  await page.getByRole("button", { name: /Demo role/ }).click();
  await page.getByRole("menuitem", { name: new RegExp(role) }).click();
}

async function confirmSignature(page: Page, confirmLabel: string, finalLabel = "Done") {
  const dialog = page.getByRole("dialog", { name: "Confirm transaction" });
  await dialog.getByRole("button", { name: confirmLabel }).click();
  await expect(page.getByText("Transaction confirmed")).toBeVisible();
  await page.getByRole("button", { name: finalLabel }).click();
}

test("customer claim is verified, approved, settled and audited", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.goto("/connect");

  await page.getByRole("button", { name: /MetaMask/ }).click();
  await page.waitForURL("**/customer/dashboard");

  await page.goto("/customer/claims/new");
  await page.locator("button[aria-pressed]").first().click();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Date of incident").fill("2026-01-10");
  await page.getByLabel(/Claimed amount/).fill("1250");
  await page.getByLabel("Location").fill("St. Martin's Hospital, London");
  await page
    .getByLabel("What happened?")
    .fill("Covered equipment failed during the insured incident and was replaced.");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.locator('input[type="file"]').setInputFiles({
    name: "claim-evidence.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("demo evidence"),
  });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Submit & sign" }).click();
  await confirmSignature(page, "Sign & submit claim", "View my claim");

  await expect(page).toHaveURL(/\/customer\/claims\/clm_/);
  const claimId = new URL(page.url()).pathname.split("/").pop()!;
  const claimNumber = (await page.locator("h1").first().textContent())?.trim() ?? "";
  expect(claimNumber).toMatch(/^CLM-2026-\d+$/);

  await switchRole(page, "Verifier");
  await page.waitForURL("**/verifier/dashboard");
  await page.goto("/verifier/queue");
  await page.getByRole("textbox", { name: "Search claims" }).fill(claimNumber);
  await page.getByRole("link", { name: `View claim ${claimNumber}` }).click();

  await page.getByRole("button", { name: "Assign to me" }).click();
  await expect(page.getByText("Verification report")).toBeVisible();
  await page.getByRole("checkbox", { name: /claim-evidence\.pdf/ }).check();
  await page
    .getByLabel("Verification notes")
    .fill("Evidence checked against the policy and consistent with the submitted claim.");
  await page.getByRole("button", { name: "Sign & submit report" }).click();
  await confirmSignature(page, "Sign verification report");
  await expect(page.getByText("Verified", { exact: true }).first()).toBeVisible();

  await switchRole(page, "Insurer");
  await page.waitForURL("**/insurer/dashboard");
  await page.goto(`/insurer/claims/${claimId}`);

  await page
    .getByLabel("Decision note")
    .fill("Approved after independent verification of evidence.");
  await page.getByRole("button", { name: "Approve claim" }).click();
  await confirmSignature(page, "Sign approval");

  await page.getByRole("button", { name: "Sign & settle payout" }).click();
  await confirmSignature(page, "Sign settlement");
  await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();

  await switchRole(page, "Admin");
  await page.waitForURL("**/admin/dashboard");
  await page.goto("/admin/audit");

  for (const eventName of [
    "ClaimSubmitted",
    "ClaimAssigned",
    "EvidenceVerified",
    "ClaimApproved",
    "PayoutSettled",
  ]) {
    await expect(
      page.locator(`[data-claim-id="${claimId}"][data-event-name="${eventName}"]`),
    ).toHaveCount(1);
  }
});
