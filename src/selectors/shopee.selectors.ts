import type { Locator, Page } from 'playwright';

/**
 * Centralized Shopee selectors (Priority: ARIA Role -> Visible Text -> Semantic DOM).
 * Avoids obfuscated CSS classes.
 */
export const ShopeeSelectors = {
  // Login & session indicators
  loginLink: (page: Page): Locator =>
    page.getByRole('link', { name: /เข้าสู่ระบบ|login/i }).first(),

  // Product page
  variantButton: (page: Page, variantName: string): Locator =>
    page.getByRole('button', { name: variantName, exact: false }).first(),

  quantityInput: (page: Page): Locator =>
    page.locator('input[type="text"][aria-label*="จำนวน"], input[type="text"][aria-label*="quantity" i], input[role="spinbutton"]').first(),

  increaseQtyButton: (page: Page): Locator =>
    page.getByRole('button', { name: /เพิ่มจำนวน|increase/i }).first(),

  buyNowButton: (page: Page): Locator =>
    page.getByRole('button', { name: /ซื้อสินค้า|ซื้อเลย|buy now/i }).first(),

  outOfStockBadge: (page: Page): Locator =>
    page.getByText(/สินค้าหมด|sold out|out of stock/i).first(),

  // Cart page
  cartCheckoutButton: (page: Page): Locator =>
    page.getByRole('button', { name: /สั่งสินค้า|check out|checkout/i }).first(),

  // Checkout page
  voucherTrigger: (page: Page): Locator =>
    page.getByRole('button', { name: /กดใช้โค้ด|โค้ดส่วนลด|select voucher/i }).first(),

  paymentMethodButton: (page: Page, methodName: string): Locator =>
    page.getByRole('button', { name: new RegExp(escapeRegex(methodName), 'i') }).first(),

  paymentMethodText: (page: Page, methodName: string): Locator =>
    page.getByText(new RegExp(escapeRegex(methodName), 'i')).first(),

  totalPaymentValue: (page: Page): Locator =>
    page.locator('text=/฿[\\d,]+(?:\\.\\d{2})?/').last(),

  placeOrderButton: (page: Page): Locator =>
    page.getByRole('button', { name: /สั่งสินค้า|place order/i }).first(),

  // Secondary Pay / Confirm Payment button (if shown after Place Order)
  payNowButton: (page: Page): Locator =>
    page.getByRole('button', { name: /ชำระเงิน|pay now|ยืนยันการชำระเงิน/i }).first(),

  // Payment page indicators
  paymentIndicators: (page: Page): Locator =>
    page.getByText(/QR PromptPay|พร้อมเพย์|สแกนเพื่อชำระ|Payment|ชำระเงิน/i).first(),

  // Human verification / CAPTCHA / Security Check
  humanCheckText: (page: Page): Locator =>
    page.getByText(/ยืนยันตัวตน|verify|slide to complete|puzzle|captcha|security check/i).first(),

  humanCheckIframe: (page: Page): Locator =>
    page.locator('iframe[src*="captcha"], iframe[src*="verify"], iframe[title*="captcha" i], iframe[title*="verify" i]').first(),
};

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
