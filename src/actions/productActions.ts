import type { Page } from 'playwright';
import { detectHumanCheck } from '../detectors/humanCheck.js';
import { classifyPage, classifyUrl } from '../detectors/pageClassifier.js';
import { ShopeeSelectors } from '../selectors/shopee.selectors.js';
import { CheckoutError, type TargetConfig } from '../types/index.js';
import { Logger } from '../utils/logger.js';

export async function selectVariantsAndBuy(
  page: Page,
  config: TargetConfig,
  logger: Logger
): Promise<'CHECKOUT_READY' | 'HUMAN_CHECK_TRIGGERED'> {
  const currentKind = await classifyPage(page);
  if (currentKind === 'CART') {
    logger.info('Currently on Cart page, clicking checkout button...', 'SELECT_AND_BUY');
    const cartBtn = ShopeeSelectors.cartCheckoutButton(page);
    await cartBtn.waitFor({ state: 'visible', timeout: config.safety.actionTimeoutMs });
    await cartBtn.click();
    return await waitAfterBuyClick(page, logger);
  }

  // Check if product is already out of stock
  const soldOut = await ShopeeSelectors.outOfStockBadge(page).isVisible().catch(() => false);
  if (soldOut) {
    throw new CheckoutError('ERR_OUT_OF_STOCK', 'Product appears to be out of stock', true);
  }

  // 1. Select variants in configured order
  for (const variant of config.product.variants) {
    const btn = ShopeeSelectors.variantButton(page, variant);
    const visible = await btn.isVisible().catch(() => false);
    if (!visible) {
      throw new CheckoutError('ERR_VARIANT_NOT_FOUND', `Variant "${variant}" not found on product page`);
    }

    const isDisabled = await btn.isDisabled().catch(() => false);
    const ariaDisabled = await btn.getAttribute('aria-disabled').catch(() => null);
    if (isDisabled || ariaDisabled === 'true') {
      throw new CheckoutError('ERR_OUT_OF_STOCK', `Variant "${variant}" is disabled / out of stock`, true);
    }

    await btn.click();
    logger.info(`Selected variant: ${variant}`, 'SELECT_AND_BUY');
  }

  // 2. Set quantity if > 1
  if (config.product.quantity > 1) {
    const qtyInput = ShopeeSelectors.quantityInput(page);
    if (await qtyInput.isVisible().catch(() => false)) {
      await qtyInput.fill(String(config.product.quantity));
      logger.info(`Set quantity to ${config.product.quantity}`, 'SELECT_AND_BUY');
    } else {
      const incBtn = ShopeeSelectors.increaseQtyButton(page);
      for (let i = 1; i < config.product.quantity; i++) {
        await incBtn.click();
      }
      logger.info(`Clicked increase quantity to ${config.product.quantity}`, 'SELECT_AND_BUY');
    }
  }

  // 3. Click Buy Now
  const buyBtn = ShopeeSelectors.buyNowButton(page);
  await buyBtn.waitFor({ state: 'visible', timeout: config.safety.actionTimeoutMs });
  if (await buyBtn.isDisabled().catch(() => false)) {
    throw new CheckoutError('ERR_OUT_OF_STOCK', 'Buy Now button is disabled', true);
  }

  await buyBtn.click();
  logger.info('Clicked Buy Now button', 'SELECT_AND_BUY');

  return await waitAfterBuyClick(page, logger);
}

async function waitAfterBuyClick(
  page: Page,
  logger: Logger
): Promise<'CHECKOUT_READY' | 'HUMAN_CHECK_TRIGGERED'> {
  // Fast stall & transition detection: wait up to 2500ms for checkout or human check
  const deadline = Date.now() + 2500;
  while (Date.now() < deadline) {
    const fastKind = classifyUrl(page.url());
    if (fastKind === 'CHECKOUT') {
      return 'CHECKOUT_READY';
    }
    if (fastKind === 'HUMAN_CHECK') {
      logger.warn(`Human check URL detected after Buy click: ${page.url()}`, 'SELECT_AND_BUY');
      return 'HUMAN_CHECK_TRIGGERED';
    }

    const hc = await detectHumanCheck(page);
    if (hc.detected) {
      logger.warn(`Human check detected after Buy click: ${hc.reason}`, 'SELECT_AND_BUY');
      return 'HUMAN_CHECK_TRIGGERED';
    }

    const kind = await classifyPage(page);
    if (kind === 'CHECKOUT') {
      return 'CHECKOUT_READY';
    }
    if (kind === 'CART') {
      const cartBtn = ShopeeSelectors.cartCheckoutButton(page);
      if (await cartBtn.isVisible().catch(() => false)) {
        await cartBtn.click();
      }
    }

    await page.waitForTimeout(75);
  }

  // Final check for human check on stall
  const hc = await detectHumanCheck(page);
  if (hc.detected) {
    return 'HUMAN_CHECK_TRIGGERED';
  }

  return 'CHECKOUT_READY';
}
