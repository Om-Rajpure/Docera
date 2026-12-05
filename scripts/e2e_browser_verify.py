"""Playwright E2E browser verification against live Web + API + PostgreSQL + Redis."""

import sys
import uuid
from playwright.sync_api import sync_playwright

WEB_URL = "http://localhost:3000"


def main() -> int:
    uid = uuid.uuid4().hex[:6]
    email = f"e2e-{uid}@docera-clinic.in"
    clinic_name = f"E2E Clinic {uid}"
    slug = f"e2e-clinic-{uid}"

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel="msedge")

        # Doctor browser context
        doc_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        doc_page = doc_ctx.new_page()

        # 1. Register
        doc_page.goto(f"{WEB_URL}/register", wait_until="networkidle")
        doc_page.get_by_label("Your full name").fill("Dr. E2E Tester")
        doc_page.get_by_label("Email address").fill(email)
        doc_page.get_by_label("Password").fill("StrongE2EPass#2026")
        doc_page.get_by_role("button", name="Create account & continue").click()
        doc_page.wait_for_url("**/app/onboarding", timeout=15_000)

        # 2. Onboarding wizard creates clinic
        doc_page.get_by_label("Clinic name").fill(clinic_name)
        doc_page.get_by_label("Specialty").fill("General Medicine")
        doc_page.get_by_label("City").fill("Pune")
        doc_page.get_by_role("button", name="Create clinic & open workspace").click()
        doc_page.wait_for_url("**/app/queue", timeout=15_000)

        # Verify clinic created, open today's queue
        doc_page.get_by_role("button", name="Open today's queue").click()
        doc_page.get_by_role("button", name="Add walk-in").wait_for(timeout=10_000)

        # 3. Add walk-in without phone number
        doc_page.get_by_role("button", name="Add walk-in").click()
        doc_page.get_by_label("Patient name").fill("Walkin NoPhone E2E")
        doc_page.get_by_role("button", name="Add to queue").click()
        doc_page.get_by_text("Added to queue").wait_for(timeout=10_000)
        doc_page.get_by_role("button", name="Done").click()

        # Verify Walkin NoPhone E2E appears with #1
        doc_page.get_by_text("Walkin NoPhone E2E").wait_for(timeout=10_000)

        # Discover clinic slug from /app/qr
        doc_page.goto(f"{WEB_URL}/app/qr", wait_until="networkidle")
        doc_page.get_by_role("heading", name=clinic_name).wait_for(timeout=10_000)
        public_url_text = doc_page.locator("span.font-token").first.inner_text()
        actual_slug = public_url_text.rstrip("/").split("/c/")[-1]

        # 4. Separate unauthenticated Patient context books via /c/{slug}
        pat_ctx = browser.new_context(viewport={"width": 390, "height": 844})
        pat_page = pat_ctx.new_page()
        pat_page.goto(f"{WEB_URL}/c/{actual_slug}", wait_until="networkidle")
        pat_page.get_by_text(clinic_name).wait_for(timeout=10_000)
        assert "Walkin NoPhone E2E" not in pat_page.content()

        pat_page.get_by_label("Patient full name").fill("Patient Online E2E")
        pat_page.get_by_label("Mobile / WhatsApp number").fill("+919876543210")
        pat_page.locator("input[type='checkbox']").check()
        pat_page.get_by_role("button", name="Submit token request").click()
        pat_page.wait_for_url("**/status/**", timeout=15_000)
        pat_page.get_by_text("waiting for confirmation").wait_for(timeout=10_000)

        # 5. Doctor accepts booking on /app/bookings
        doc_page.goto(f"{WEB_URL}/app/bookings", wait_until="networkidle")
        doc_page.get_by_text("Patient Online E2E").wait_for(timeout=10_000)
        doc_page.get_by_role("button", name="Accept & assign token").click()
        doc_page.get_by_text("token #2").wait_for(timeout=10_000)

        # Patient status page updates to confirmed
        pat_page.get_by_role("button", name="Refresh status").click()
        pat_page.get_by_text("Your token is confirmed!").wait_for(timeout=10_000)

        # 6. Doctor calls next patient on /app/queue
        doc_page.goto(f"{WEB_URL}/app/queue", wait_until="networkidle")
        doc_page.get_by_role("button", name="Call next patient").click()
        doc_page.get_by_text("Now serving").wait_for(timeout=10_000)
        doc_page.get_by_text("Walkin NoPhone E2E").first.wait_for(timeout=10_000)

        print(f"E2E BROWSER VERIFICATION PASSED (slug={actual_slug}, unused={slug})")
        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
