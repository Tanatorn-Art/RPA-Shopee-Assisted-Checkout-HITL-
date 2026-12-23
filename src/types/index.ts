export type FsmState =
  | 'IDLE'
  | 'PRE_WARM'
  | 'WAIT_FOR_TRIGGER'
  | 'SELECT_AND_BUY'
  | 'PAUSED_HUMAN_CHECK'
  | 'CONTEXT_RECOVERY'
  | 'CHECKOUT_PREP'
  | 'PLACE_ORDER'
  | 'PAYMENT_HANDOFF'
  | 'COMPLETED'
  | 'ABORTED';

export type PageKind =
  | 'LOGIN'
  | 'HUMAN_CHECK'
  | 'PRODUCT'
  | 'CART'
  | 'CHECKOUT'
  | 'PAYMENT'
  | 'UNKNOWN';

export type ErrorCode =
  | 'ERR_NOT_LOGGED_IN'
  | 'ERR_VARIANT_NOT_FOUND'
  | 'ERR_OUT_OF_STOCK'
  | 'ERR_PRICE_EXCEEDED'
  | 'ERR_PAYMENT_METHOD_UNAVAILABLE'
  | 'ERR_TIMEOUT_STEP'
  | 'ERR_ABORTED_BY_USER'
  | 'ERR_CONFIG_INVALID'
  | 'ERR_UNEXPECTED';

export interface TargetConfig {
  browser: {
    userDataDir: string;
    headless: boolean;
    channel?: 'chrome' | 'msedge' | 'chromium';
    viewport: {
      width: number;
      height: number;
    };
  };
  product: {
    url: string;
    variants: string[];
    quantity: number;
  };
  schedule: {
    enabled: boolean;
    targetTime: string;
    preRefreshOffsetMs: number;
    ntpServer: string;
  };
  checkout: {
    maxPriceLimit: number;
    applyPlatformVoucher: boolean;
    applyShopVoucher: boolean;
    paymentMethod: string;
  };
  humanInTheLoop: {
    enableSoundAlert: boolean;
    enableDesktopNotification: boolean;
    bringWindowToFront: boolean;
    resumeStabilityWaitMs: number;
    hotkeys: {
      start: string;
      manualResume: string;
      emergencyStop: string;
    };
  };
  safety: {
    dryRun: boolean;
    screenshotOnError: boolean;
    maxRetryPerStep: number;
    actionTimeoutMs: number;
  };
}

export class CheckoutError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly recoverable: boolean = false
  ) {
    super(message);
    this.name = 'CheckoutError';
  }
}
