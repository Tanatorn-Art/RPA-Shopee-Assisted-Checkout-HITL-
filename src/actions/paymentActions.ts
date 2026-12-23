import type { Page } from 'playwright';
import { detectHumanCheck } from '../detectors/humanCheck.js';
import { classifyPage } from '../detectors/pageClassifier.js';
import { ShopeeSelectors } from '../selectors/shopee.selectors.js';
import type { TargetConfig } from '../types/index.js';
import { Logger } from '../utils/logger.js';
import { Notifier } from '../utils/notifier.js';

export async function executePlaceOrder(
  page: Page,
  config: TargetConfig,
  logger: Logger,
  totalPrice: number,
  startedAtMs: number
): Promise<'DRY_RUN_DONE' | 'HUMAN_CHECK_TRIGGERED' | 'ORDER_PLACED'> {
  const placeOrderBtn = ShopeeSelectors.placeOrderButton(page);
  await placeOrderBtn.waitFor({ state: 'visible', timeout: config.safety.actionTimeoutMs });

  if (config.safety.dryRun) {
    // Highlight the Place Order button without clicking it
    await placeOrderBtn.evaluate((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.style.outline = '4px solid #00e676';
      htmlEl.style.boxShadow = '0 0 18px #00e676';
      htmlEl.setAttribute('data-dry-run-highlighted', 'true');
    }).catch(() => {});

    const elapsedMs = Date.now() - startedAtMs;
    logger.info(
      `[DRY-RUN] Highlighted Place Order button (not clicked). Total=฿${totalPrice.toLocaleString()}, Elapsed=${elapsedMs}ms`,
      'PLACE_ORDER'
    );
    return 'DRY_RUN_DONE';
  }

  await placeOrderBtn.click();
  logger.info('Clicked Place Order button!', 'PLACE_ORDER');

  // Watch swiftly for secondary Pay Now button, payment page, or human check
  const deadline = Date.now() + config.safety.actionTimeoutMs;
  while (Date.now() < deadline) {
    const hc = await detectHumanCheck(page);
    if (hc.detected) {
      return 'HUMAN_CHECK_TRIGGERED';
    }

    const payBtn = ShopeeSelectors.payNowButton(page);
    if (await payBtn.isVisible().catch(() => false)) {
      if (!(await payBtn.isDisabled().catch(() => true))) {
        await payBtn.click().catch(() => {});
        logger.info('Clicked secondary Pay Now button!', 'PLACE_ORDER');
      }
    }

    const kind = await classifyPage(page);
    if (kind === 'PAYMENT') {
      return 'ORDER_PLACED';
    }
    await page.waitForTimeout(80);
  }

  return 'ORDER_PLACED';
}

export async function handoffPayment(
  page: Page,
  config: TargetConfig,
  logger: Logger,
  notifier: Notifier
): Promise<void> {
  await ShopeeSelectors.paymentIndicators(page)
    .waitFor({ state: 'visible', timeout: config.safety.actionTimeoutMs })
    .catch(() => {});

  if (config.humanInTheLoop.bringWindowToFront) {
    await page.bringToFront().catch(() => {});
  }

  await notifier.alertSuccess(
    config.humanInTheLoop.enableSoundAlert,
    config.humanInTheLoop.enableDesktopNotification,
    'ถึงหน้าชำระเงินแล้ว! กรุณาตรวจสอบและชำระเงินด้วยตนเอง'
  );

  logger.info('PAYMENT_HANDOFF: Control handed back to user for payment completion.', 'PAYMENT_HANDOFF');
}
