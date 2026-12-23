import type { Page } from 'playwright';
import { ShopeeSelectors } from '../selectors/shopee.selectors.js';
import type { PageKind } from '../types/index.js';

const HUMAN_CHECK_URL_PATTERNS = [/\/verify\//i, /\/captcha/i, /\/security\/verify/i];
const LOGIN_URL_PATTERNS = [/\/buyer\/login/i, /\/user\/login/i];
const CHECKOUT_URL_PATTERNS = [/\/checkout/i];
const CART_URL_PATTERNS = [/\/cart/i];
const PAYMENT_URL_PATTERNS = [/\/payment/i, /\/pay\//i];
const PRODUCT_URL_PATTERNS = [/-i\.\d+\.\d+/i, /\/product\/\d+\/\d+/i];

/**
 * Pure URL-based fast classification for unit testing and quick checks.
 */
export function classifyUrl(url: string): PageKind {
  if (HUMAN_CHECK_URL_PATTERNS.some((re) => re.test(url))) return 'HUMAN_CHECK';
  if (LOGIN_URL_PATTERNS.some((re) => re.test(url))) return 'LOGIN';
  if (PAYMENT_URL_PATTERNS.some((re) => re.test(url))) return 'PAYMENT';
  if (CHECKOUT_URL_PATTERNS.some((re) => re.test(url))) return 'CHECKOUT';
  if (CART_URL_PATTERNS.some((re) => re.test(url))) return 'CART';
  if (PRODUCT_URL_PATTERNS.some((re) => re.test(url))) return 'PRODUCT';
  return 'UNKNOWN';
}

/**
 * Classifies the current Playwright page using URL + DOM inspection.
 */
export async function classifyPage(page: Page): Promise<PageKind> {
  const url = page.url();
  const byUrl = classifyUrl(url);
  if (byUrl === 'HUMAN_CHECK' || byUrl === 'LOGIN') {
    return byUrl;
  }

  // Check DOM for human check overlay/iframe even if URL didn't change
  const hasHumanIframe = await ShopeeSelectors.humanCheckIframe(page).isVisible().catch(() => false);
  const hasHumanText = await ShopeeSelectors.humanCheckText(page).isVisible().catch(() => false);
  if (hasHumanIframe || hasHumanText) {
    return 'HUMAN_CHECK';
  }

  if (byUrl !== 'UNKNOWN') {
    return byUrl;
  }

  // Fallback DOM checks
  const hasPlaceOrder = await ShopeeSelectors.placeOrderButton(page).isVisible().catch(() => false);
  if (hasPlaceOrder) return 'CHECKOUT';

  const hasBuyNow = await ShopeeSelectors.buyNowButton(page).isVisible().catch(() => false);
  if (hasBuyNow) return 'PRODUCT';

  const hasPayment = await ShopeeSelectors.paymentIndicators(page).isVisible().catch(() => false);
  if (hasPayment) return 'PAYMENT';

  return 'UNKNOWN';
}
