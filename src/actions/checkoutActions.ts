import type { Page } from 'playwright';
import { ShopeeSelectors } from '../selectors/shopee.selectors.js';
import { CheckoutError, type TargetConfig } from '../types/index.js';
import { Logger } from '../utils/logger.js';

/**
 * Parses a Thai Baht / numeric price string such as "฿15,900", "฿1,299.50", or "15900" into a number.
 */
export function parsePriceThb(rawText: string): number {
  const cleaned = rawText.replace(/[^\d.]/g, '');
  const value = Number.parseFloat(cleaned);
  if (Number.isNaN(value)) {
    throw new CheckoutError('ERR_UNEXPECTED', `Could not parse price from text: "${rawText}"`);
  }
  return value;
}

/**
 * Enforces the Price Guard: throws ERR_PRICE_EXCEEDED if total > maxPriceLimit.
 */
export function assertPriceWithinLimit(totalPrice: number, maxPriceLimit: number): void {
  if (totalPrice > maxPriceLimit) {
    throw new CheckoutError(
      'ERR_PRICE_EXCEEDED',
      `Total price ฿${totalPrice.toLocaleString()} exceeds maxPriceLimit ฿${maxPriceLimit.toLocaleString()}`
    );
  }
}

export async function prepareCheckout(
  page: Page,
  config: TargetConfig,
  logger: Logger
): Promise<number> {
  // Wait for Place Order button to ensure checkout page is rendered
  const placeOrderBtn = ShopeeSelectors.placeOrderButton(page);
  await placeOrderBtn.waitFor({ state: 'visible', timeout: config.safety.actionTimeoutMs });

  // 1. Optional Voucher Selection (best-effort in MVP)
  if (config.checkout.applyPlatformVoucher || config.checkout.applyShopVoucher) {
    const voucherBtn = ShopeeSelectors.voucherTrigger(page);
    if (await voucherBtn.isVisible().catch(() => false)) {
      logger.info('Opening voucher modal (best-effort)...', 'CHECKOUT_PREP');
      await voucherBtn.click().catch(() => {});
      const okBtn = page.getByRole('button', { name: /ตกลง|ok|confirm/i }).first();
      if (await okBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await okBtn.click().catch(() => {});
      }
    }
  }

  // 2. Select Payment Method
  const method = config.checkout.paymentMethod;
  if (method) {
    const methodBtn = ShopeeSelectors.paymentMethodButton(page, method);
    const methodText = ShopeeSelectors.paymentMethodText(page, method);

    if (await methodBtn.isVisible().catch(() => false)) {
      if (await methodBtn.isDisabled().catch(() => false)) {
        throw new CheckoutError('ERR_PAYMENT_METHOD_UNAVAILABLE', `Payment method "${method}" is disabled`);
      }
      await methodBtn.click();
      if (config.safety.dryRun) {
        await methodBtn.evaluate((el) => {
          (el as HTMLElement).style.outline = '3px solid #00b0ff';
        }).catch(() => {});
      }
      logger.info(`Selected payment method: ${method}`, 'CHECKOUT_PREP');
    } else if (await methodText.isVisible().catch(() => false)) {
      await methodText.click();
      if (config.safety.dryRun) {
        await methodText.evaluate((el) => {
          (el as HTMLElement).style.outline = '3px solid #00b0ff';
        }).catch(() => {});
      }
      logger.info(`Selected payment method (text match): ${method}`, 'CHECKOUT_PREP');
    } else {
      throw new CheckoutError('ERR_PAYMENT_METHOD_UNAVAILABLE', `Payment method "${method}" not found`);
    }
  }

  // 3. Price Guard Check (MUST run right before placing order)
  const totalLocator = ShopeeSelectors.totalPaymentValue(page);
  await totalLocator.waitFor({ state: 'visible', timeout: config.safety.actionTimeoutMs });
  const rawPrice = await totalLocator.innerText();
  const totalPrice = parsePriceThb(rawPrice);

  assertPriceWithinLimit(totalPrice, config.checkout.maxPriceLimit);
  logger.info(
    `Price Guard PASSED: ฿${totalPrice.toLocaleString()} <= limit ฿${config.checkout.maxPriceLimit.toLocaleString()}`,
    'CHECKOUT_PREP'
  );

  return totalPrice;
}
