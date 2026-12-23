import fs from 'node:fs';
import path from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';
import type { TargetConfig } from '../types/index.js';
import { Logger } from '../utils/logger.js';

export interface BrowserSession {
  context: BrowserContext;
  page: Page;
}

/**
 * Launches a persistent browser profile so existing Shopee login cookies are reused.
 */
export async function launchPersistentBrowser(
  config: TargetConfig,
  logger: Logger
): Promise<BrowserSession> {
  const userDataDir = path.resolve(process.cwd(), config.browser.userDataDir);
  fs.mkdirSync(userDataDir, { recursive: true });

  const launchOptions: Parameters<typeof chromium.launchPersistentContext>[1] = {
    headless: config.browser.headless,
    viewport: config.browser.viewport,
    args: ['--disable-blink-features=AutomationControlled'],
    ...(config.browser.channel && config.browser.channel !== 'chromium'
      ? { channel: config.browser.channel }
      : {}),
  };

  logger.info(`Launching persistent browser at ${userDataDir} (channel=${config.browser.channel ?? 'chromium'})`);

  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(userDataDir, launchOptions);
  } catch (err) {
    if (launchOptions.channel) {
      logger.warn(`Failed to launch channel=${launchOptions.channel}, falling back to bundled Chromium: ${(err as Error).message}`);
      delete launchOptions.channel;
      context = await chromium.launchPersistentContext(userDataDir, launchOptions);
    } else {
      throw err;
    }
  }

  const page = context.pages()[0] ?? (await context.newPage());
  page.setDefaultTimeout(config.safety.actionTimeoutMs);

  return { context, page };
}
