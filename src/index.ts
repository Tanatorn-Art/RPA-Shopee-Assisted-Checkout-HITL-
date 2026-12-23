import { executePlaceOrder, handoffPayment } from './actions/paymentActions.js';
import { prepareCheckout } from './actions/checkoutActions.js';
import { selectVariantsAndBuy } from './actions/productActions.js';
import { loadConfig } from './config/loadConfig.js';
import { launchPersistentBrowser } from './core/browser.js';
import { recoverContextState } from './core/contextRecover.js';
import { StateMachine } from './core/stateMachine.js';
import { detectHumanCheck, waitForHumanResolution } from './detectors/humanCheck.js';
import { classifyPage } from './detectors/pageClassifier.js';
import { ShopeeSelectors } from './selectors/shopee.selectors.js';
import { CheckoutError } from './types/index.js';
import { setupHotkeys } from './utils/hotkeys.js';
import { Logger } from './utils/logger.js';
import { Notifier } from './utils/notifier.js';
import { getSyncedNowMs, syncTimeOffset } from './utils/timeSync.js';

async function main(): Promise<void> {
  const logger = new Logger();
  const notifier = new Notifier();
  const config = loadConfig();
  const fsm = new StateMachine(logger);

  logger.info(`Starting Shopee Assisted Checkout MVP (dryRun=${config.safety.dryRun})`, 'IDLE');

  const { context, page } = await launchPersistentBrowser(config, logger);

  let startTriggerResolve: (() => void) | null = null;
  let manualResumeResolve: (() => void) | null = null;

  const cleanupHotkeys = setupHotkeys(page, config, logger, {
    onStart: () => {
      startTriggerResolve?.();
      startTriggerResolve = null;
    },
    onManualResume: () => {
      manualResumeResolve?.();
      manualResumeResolve = null;
    },
    onEmergencyStop: () => {
      fsm.abort('Emergency Stop hotkey pressed');
      startTriggerResolve?.();
      manualResumeResolve?.();
    },
  });

  const waitForManualResume = (): Promise<void> =>
    new Promise((resolve) => {
      manualResumeResolve = resolve;
      fsm.signal.addEventListener('abort', () => resolve(), { once: true });
    });

  let startedAtMs = Date.now();
  let lastTotalPrice = 0;

  try {
    // 1. PRE_WARM
    fsm.transition('PRE_WARM');
    const timeSync = await syncTimeOffset(config.schedule.ntpServer);
    logger.info(
      `Time synced via ${timeSync.source}: offset=${timeSync.offsetMs}ms, rtt=${timeSync.rttMs}ms`,
      'PRE_WARM'
    );

    await page.goto(config.product.url, { waitUntil: 'domcontentloaded' });
    fsm.ensureNotAborted();

    // Check login status
    const initialKind = await classifyPage(page);
    const hasLoginLink = await ShopeeSelectors.loginLink(page).isVisible().catch(() => false);
    if (initialKind === 'LOGIN' || hasLoginLink) {
      throw new CheckoutError(
        'ERR_NOT_LOGGED_IN',
        'Not logged in to Shopee in this browser profile. Please log in manually and restart.'
      );
    }

    if (initialKind === 'HUMAN_CHECK') {
      fsm.transition('PAUSED_HUMAN_CHECK', 'Detected during PRE_WARM');
      await waitForHumanResolution({
        page,
        config,
        logger,
        notifier,
        signal: fsm.signal,
        manualResumePromise: waitForManualResume,
      });
      fsm.transition('CONTEXT_RECOVERY');
      await recoverContextState(page, 'WAIT_FOR_TRIGGER', logger);
    }

    // 2. WAIT_FOR_TRIGGER
    fsm.transition('WAIT_FOR_TRIGGER');
    if (config.schedule.enabled) {
      const targetMs = Date.parse(config.schedule.targetTime);
      const refreshAtMs = targetMs - config.schedule.preRefreshOffsetMs;
      logger.info(`Scheduled trigger at ${config.schedule.targetTime} (refresh offset -${config.schedule.preRefreshOffsetMs}ms)`, 'WAIT_FOR_TRIGGER');

      while (!fsm.isAborted && getSyncedNowMs(timeSync.offsetMs) < refreshAtMs) {
        const remaining = refreshAtMs - getSyncedNowMs(timeSync.offsetMs);
        const stepMs = remaining > 1000 ? 200 : Math.max(10, Math.min(remaining, 25));
        await sleep(stepMs, fsm.signal);
      }
      fsm.ensureNotAborted();

      logger.info('Trigger time reached! Reloading product page...', 'WAIT_FOR_TRIGGER');
      await page.reload({ waitUntil: 'domcontentloaded' });
    } else {
      logger.info(
        `Schedule disabled. Press ${config.humanInTheLoop.hotkeys.start} (in terminal or browser) to start checkout, or ${config.humanInTheLoop.hotkeys.emergencyStop} to abort.`,
        'WAIT_FOR_TRIGGER'
      );
      await new Promise<void>((resolve) => {
        startTriggerResolve = resolve;
        fsm.signal.addEventListener('abort', () => resolve(), { once: true });
      });
      fsm.ensureNotAborted();
    }

    startedAtMs = Date.now();
    fsm.transition('SELECT_AND_BUY');

    // Main FSM execution loop with HITL Pause/Resume & Retries
    let retries = 0;
    while (!fsm.isAborted && fsm.state !== 'COMPLETED' && fsm.state !== 'ABORTED') {
      // Parallel guard check before each step
      const hc = await detectHumanCheck(page);
      if (hc.detected && fsm.state !== 'PAUSED_HUMAN_CHECK') {
        fsm.transition('PAUSED_HUMAN_CHECK', hc.reason);
      }

      try {
        switch (fsm.state) {
          case 'SELECT_AND_BUY': {
            const res = await selectVariantsAndBuy(page, config, logger);
            if (res === 'HUMAN_CHECK_TRIGGERED') {
              fsm.transition('PAUSED_HUMAN_CHECK', 'Triggered after Buy click');
            } else {
              retries = 0;
              fsm.transition('CHECKOUT_PREP');
            }
            break;
          }

          case 'PAUSED_HUMAN_CHECK': {
            await waitForHumanResolution({
              page,
              config,
              logger,
              notifier,
              signal: fsm.signal,
              manualResumePromise: waitForManualResume,
            });
            fsm.transition('CONTEXT_RECOVERY');
            break;
          }

          case 'CONTEXT_RECOVERY': {
            const nextState = await recoverContextState(page, fsm.previousActiveState, logger);
            fsm.transition(nextState);
            break;
          }

          case 'CHECKOUT_PREP': {
            lastTotalPrice = await prepareCheckout(page, config, logger);
            retries = 0;
            fsm.transition('PLACE_ORDER');
            break;
          }

          case 'PLACE_ORDER': {
            const res = await executePlaceOrder(page, config, logger, lastTotalPrice, startedAtMs);
            if (res === 'HUMAN_CHECK_TRIGGERED') {
              fsm.transition('PAUSED_HUMAN_CHECK', 'Triggered after Place Order');
            } else if (res === 'DRY_RUN_DONE') {
              fsm.transition('COMPLETED', 'Dry-run finished safely');
            } else {
              fsm.transition('PAYMENT_HANDOFF');
            }
            break;
          }

          case 'PAYMENT_HANDOFF': {
            await handoffPayment(page, config, logger, notifier);
            fsm.transition('COMPLETED', 'Handed off to user');
            break;
          }
        }
      } catch (err) {
        if (fsm.isAborted) break;

        if (err instanceof CheckoutError && err.recoverable && retries < config.safety.maxRetryPerStep) {
          retries++;
          logger.warn(
            `Recoverable error (${err.code}): ${err.message}. Retry ${retries}/${config.safety.maxRetryPerStep}...`,
            fsm.state,
            err.code
          );
          await sleep(150, fsm.signal);
          continue;
        }
        throw err;
      }
    }
  } catch (err) {
    const code = err instanceof CheckoutError ? err.code : 'ERR_UNEXPECTED';
    const message = (err as Error).message;
    logger.error(message, fsm.state, code);

    if (config.safety.screenshotOnError) {
      await logger.captureScreenshot(page, code);
    }

    if (!fsm.isAborted) {
      fsm.abort(message);
    }
    process.exitCode = 1;
  } finally {
    cleanupHotkeys();
    logger.info('Session ended. Browser window will remain open for inspection unless closed by user.', fsm.state);
    // Keep browser context open if completed in dryRun or payment handoff so user can inspect/pay;
    // disconnect gracefully on abort only if headless.
    if (config.browser.headless) {
      await context.close().catch(() => {});
    }
  }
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

main();
