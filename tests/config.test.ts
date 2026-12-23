import { describe, expect, it } from 'vitest';
import { validateConfig } from '../src/config/loadConfig.js';
import type { TargetConfig } from '../src/types/index.js';

function makeValidConfig(): TargetConfig {
  return {
    browser: {
      userDataDir: './chrome-profile',
      headless: false,
      channel: 'chrome',
      viewport: { width: 1280, height: 800 },
    },
    product: {
      url: 'https://shopee.co.th/example-i.123.456',
      variants: ['สีดำ'],
      quantity: 1,
    },
    schedule: {
      enabled: false,
      targetTime: '2026-12-25T12:00:00.000+07:00',
      preRefreshOffsetMs: 300,
      ntpServer: 'pool.ntp.org',
    },
    checkout: {
      maxPriceLimit: 15900,
      applyPlatformVoucher: true,
      applyShopVoucher: false,
      paymentMethod: 'QR PromptPay',
    },
    humanInTheLoop: {
      enableSoundAlert: true,
      enableDesktopNotification: true,
      bringWindowToFront: true,
      resumeStabilityWaitMs: 600,
      hotkeys: { start: 'F8', manualResume: 'F9', emergencyStop: 'Escape' },
    },
    safety: {
      dryRun: true,
      screenshotOnError: true,
      maxRetryPerStep: 3,
      actionTimeoutMs: 5000,
    },
  };
}

describe('Config Validation', () => {
  it('accepts a valid configuration', () => {
    expect(() => validateConfig(makeValidConfig())).not.toThrow();
  });

  it('rejects invalid product URL or non-positive maxPriceLimit', () => {
    const badUrl = makeValidConfig();
    badUrl.product.url = 'not-a-url';
    expect(() => validateConfig(badUrl)).toThrowError(/product\.url/);

    const badLimit = makeValidConfig();
    badLimit.checkout.maxPriceLimit = 0;
    expect(() => validateConfig(badLimit)).toThrowError(/maxPriceLimit/);
  });
});
