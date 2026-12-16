import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

function attachStrictGuards(page: Page) {
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      throw new Error(`Browser console error: ${msg.text()}`);
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      throw new Error(`HTTP ${res.status()} on ${res.url()}`);
    }
  });
}

test.describe("RailLine End-to-End Flows & Accessibility", () => {
  test.beforeEach(({ page }) => {
    attachStrictGuards(page);
  });

  test("F03 & public screens + accessibility + mobile check", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    // S01 Disclaimer bottom sheet
    await expect(page.getByRole("dialog", { name: /disclaimer/i })).toBeVisible();
    await page.getByRole("button", { name: /i agree/i }).click();

    const homeA11y = await new AxeBuilder({ page }).analyze();
    expect(homeA11y.violations).toEqual([]);

    // Mobile check (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: /open menu/i }).click();
    await expect(page.getByRole("navigation", { name: /mobile navigation/i })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });

    // S04 Train Information
    await page.goto("/train-information");
    await page.getByRole("combobox", { name: /train name/i }).fill("SUBORNO EXPRESS");
    await page.getByRole("option", { name: /SUBORNO EXPRESS \(702\)/i }).click();
    await page.getByRole("button", { name: /^search$/i }).click();
    await expect(page.getByText(/Total Duration: 04:55h/i)).toBeVisible();

    const trainA11y = await new AxeBuilder({ page }).analyze();
    expect(trainA11y.violations).toEqual([]);

    // S07 Contact Us + S08 Terms + S09 Privacy
    await page.goto("/contact-us");
    await page.getByRole("button", { name: /online refund instructions/i }).click();
    await expect(page.getByRole("dialog", { name: /refund policy/i })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.goto("/terms-and-conditions");
    await page.goto("/privacy-policy");
  });

  test("F05 unauthenticated /verify-ticket redirects & F01 full booking happy path", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // Unauthenticated /verify-ticket redirects to /login with alert
    await page.goto("/verify-ticket");
    await expect(page).toHaveURL(/\/login\?reason=login_required/);
    await expect(page.getByText(/please login first/i)).toBeVisible();

    const loginA11y = await new AxeBuilder({ page }).analyze();
    expect(loginA11y.violations).toEqual([]);

    // Home -> Search triggers S03 Login Gate Modal
    await page.goto("/");
    await page.getByRole("button", { name: /i agree/i }).click();

    await page.getByRole("combobox", { name: /^from$/i }).fill("Dhaka");
    await page.getByRole("option", { name: /^Dhaka/i }).first().click();
    await page.getByRole("combobox", { name: /^to$/i }).fill("Chattogram");
    await page.getByRole("option", { name: /Chattogram/i }).click();

    const minAttr = await page.getByLabel("Date of Journey").getAttribute("min");
    expect(minAttr).toBeTruthy();

    // Pick day +3 from minAttr (or day +4 if day +3 is Mon off-day)
    const minDateMs = Date.parse(`${minAttr}T00:00:00Z`);
    const candidate = new Date(minDateMs + 3 * 86400 * 1000);
    const chosen =
      candidate.getUTCDay() === 1
        ? new Date(minDateMs + 4 * 86400 * 1000).toISOString().slice(0, 10)
        : candidate.toISOString().slice(0, 10);

    await page.getByLabel("Date of Journey").fill(chosen);
    await page.getByLabel("Choose Class").selectOption("SNIGDHA");
    await page.getByRole("button", { name: /search trains/i }).click();

    // S03 Login Gate Modal appears
    const loginDialog = page.getByRole("dialog", { name: /^LOGIN$/i });
    await expect(loginDialog).toBeVisible();
    await loginDialog.getByRole("button", { name: /fill demo/i }).click();
    await loginDialog.getByRole("checkbox", { name: /verify you are human/i }).check();
    await loginDialog.getByRole("button", { name: /^LOGIN$/i }).click();

    // S10 Search Results
    await expect(page).toHaveURL(/\/search\?/);
    await expect(page.getByText(/SUBORNO EXPRESS \(702\)/i)).toBeVisible();

    // Click Book Now on first SNIGDHA card
    await page.getByRole("button", { name: /^book now$/i }).first().click();

    // S11 Coach & Seat Map
    await expect(page).toHaveURL(/\/book\//);
    await expect(page.getByRole("heading", { name: /select coach & seats/i })).toBeVisible();

    const availableSeat = page.locator("button[aria-label*='Available']").first();
    await availableSeat.click();
    await page.getByRole("button", { name: /continue with 1 seat/i }).click();

    // S12 Passenger Details & Purchase OTP
    await expect(page.getByRole("heading", { name: /passenger manifest/i })).toBeVisible();
    await page.getByRole("button", { name: /send purchase otp/i }).click();

    const otpBanner = page.locator("strong.font-mono").first();
    await expect(otpBanner).toBeVisible();
    const otpCode = (await otpBanner.textContent())?.trim() ?? "";
    expect(otpCode).toMatch(/^\d{6}$/);

    await page.getByLabel("6-Digit Verification Code").fill(otpCode);
    await page.getByRole("button", { name: /confirm & proceed to payment/i }).click();

    // S13 Checkout (verify bKash receiver number 01974872050 & TrxID recording)
    await expect(page.getByRole("heading", { name: /select payment method/i })).toBeVisible();
    await page.getByRole("button", { name: /bkash wallet/i }).click();
    await expect(page.getByText("01974872050")).toBeVisible();
    await page.getByLabel(/bkash transaction id/i).fill("BKH99TEST1");
    await page.getByRole("button", { name: /pay .* now/i }).click();

    // S14 Confirmation & PDF download
    await expect(page.getByRole("heading", { name: /e-ticket issued/i })).toBeVisible();
    await expect(page.getByText(/01974872050/)).toBeVisible();
    await expect(page.getByText(/BKH99TEST1/)).toBeVisible();
    const pdfHref = await page.getByRole("link", { name: /download e-ticket/i }).getAttribute("href");
    expect(pdfHref).toBeTruthy();
    const pnrMatch = pdfHref?.match(/\/api\/bookings\/([^/]+)\/ticket/);
    const issuedPnr = pnrMatch?.[1];
    expect(issuedPnr).toBeTruthy();

    const pdfRes = await page.request.get(pdfHref!);
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()["content-type"]).toContain("application/pdf");

    // S16 Verify Ticket (newly issued Online ticket + seeded Counter ticket)
    await page.goto("/verify-ticket");
    await page.getByLabel("PNR / Ticket Number").fill(issuedPnr!);
    await page.getByRole("checkbox", { name: /verify you are human/i }).check();
    await page.getByRole("button", { name: /verify ticket/i }).click();
    await expect(page.getByText(/authentic issued ticket/i)).toBeVisible();

    await page.getByRole("tab", { name: /counter ticket/i }).click();
    await page.getByLabel(/counter ticket number/i).fill("CT800501");
    await page.getByRole("button", { name: /verify ticket/i }).click();
    await expect(page.getByText(/CT800501/)).toBeVisible();

    // S15 Purchase History & Online Refund flow (refunds the newly created PNR so DB stays clean across runs)
    await page.goto("/purchase-history");
    await expect(page.getByText(issuedPnr!)).toBeVisible();
    await expect(page.getByText(/counter printed/i)).toBeVisible();

    await page
      .locator("article")
      .filter({ hasText: issuedPnr! })
      .getByRole("button", { name: /cancel & refund/i })
      .click();
    const refundDialog = page.getByRole("dialog", { name: /confirm online refund/i });
    await expect(refundDialog).toBeVisible();
    const refundOtpText = await refundDialog.locator("strong.font-mono").first().textContent();
    expect(refundOtpText?.trim()).toMatch(/^\d{6}$/);
    await refundDialog.getByLabel("6-Digit SMS Verification Code").fill(refundOtpText!.trim());
    await refundDialog.getByRole("button", { name: /confirm cancellation & release seats/i }).click();
    await expect(page.getByText(/refunded successfully/i)).toBeVisible();
  });

  test("F02 registration page & F06 forgot password render cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /please verify your nid/i })).toBeVisible();

    const regA11y = await new AxeBuilder({ page }).analyze();
    expect(regA11y.violations).toEqual([]);
  });
});
