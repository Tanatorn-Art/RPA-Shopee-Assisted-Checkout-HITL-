import type { Page } from 'playwright';
import { ShopeeSelectors } from '../selectors/shopee.selectors.js';
import type { TargetConfig } from '../types/index.js';
import { Logger } from '../utils/logger.js';
import { Notifier } from '../utils/notifier.js';
import { classifyUrl } from './pageClassifier.js';

export interface HumanCheckStatus {
  detected: boolean;
  reason?: string;
}

/**
 * Checks whether a human verification / CAPTCHA / security gate is currently active.
 * Read-only inspection: never clicks or attempts to solve/bypass.
 */
export async function detectHumanCheck(page: Page): Promise<HumanCheckStatus> {
  const url = page.url();
  if (classifyUrl(url) === 'HUMAN_CHECK') {
    return { detected: true, reason: `URL matched verification path: ${url}` };
  }

  const iframeVisible = await ShopeeSelectors.humanCheckIframe(page).isVisible().catch(() => false);
  if (iframeVisible) {
    return { detected: true, reason: 'Verification iframe detected in DOM' };
  }

  const textVisible = await ShopeeSelectors.humanCheckText(page).isVisible().catch(() => false);
  if (textVisible) {
    return { detected: true, reason: 'Verification prompt text detected in DOM' };
  }

  return { detected: false };
}

export interface WaitForHumanResolutionOptions {
  page: Page;
  config: TargetConfig;
  logger: Logger;
  notifier: Notifier;
  signal: AbortSignal;
  manualResumePromise: () => Promise<void>;
}

/**
 * Freezes automation, alerts the user, and waits passively until either:
 * 1. Verification UI disappears and stays gone for resumeStabilityWaitMs, OR
 * 2. User presses the manual resume hotkey (F9), OR
 * 3. Abort signal fires (ESC).
 */
export async function waitForHumanResolution(opts: WaitForHumanResolutionOptions): Promise<'AUTO_RESUMED' | 'MANUAL_RESUMED'> {
  const { page, config, logger, notifier, signal, manualResumePromise } = opts;

  if (config.humanInTheLoop.bringWindowToFront) {
    await page.bringToFront().catch(() => {});
  }

  await notifier.alertHumanCheck(
    config.humanInTheLoop.enableSoundAlert,
    config.humanInTheLoop.enableDesktopNotification
  );

  logger.warn(
    `PAUSED_HUMAN_CHECK: Waiting for user to complete verification (or press ${config.humanInTheLoop.hotkeys.manualResume} to resume).`,
    'PAUSED_HUMAN_CHECK'
  );

  const stabilityMs = config.humanInTheLoop.resumeStabilityWaitMs ?? 600;
  let clearSince: number | null = null;
  let resolvedByManual = false;

  const manualRace = manualResumePromise().then(() => {
    resolvedByManual = true;
  });

  while (!signal.aborted && !resolvedByManual) {
    const status = await detectHumanCheck(page);
    if (!status.detected) {
      if (clearSince === null) {
        clearSince = Date.now();
      } else if (Date.now() - clearSince >= stabilityMs) {
        logger.info('Human verification cleared and stabilized.', 'PAUSED_HUMAN_CHECK');
        return 'AUTO_RESUMED';
      }
    } else {
      clearSince = null;
    }

    await Promise.race([
      sleep(250, signal),
      manualRace,
    ]);
  }

  if (signal.aborted) {
    throw new Error('Aborted while waiting for human verification');
  }

  logger.info('Manual resume triggered by user.', 'PAUSED_HUMAN_CHECK');
  return 'MANUAL_RESUMED';
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}
