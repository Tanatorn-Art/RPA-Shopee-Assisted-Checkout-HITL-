import fs from 'node:fs';
import path from 'node:path';
import { CheckoutError, TargetConfig } from '../types/index.js';

/**
 * Loads and validates target.config.json from disk.
 */
export function loadConfig(configPath = path.resolve(process.cwd(), 'config/target.config.json')): TargetConfig {
  if (!fs.existsSync(configPath)) {
    throw new CheckoutError('ERR_CONFIG_INVALID', `Config file not found at: ${configPath}`);
  }

  const raw = fs.readFileSync(configPath, 'utf-8');
  let parsed: TargetConfig;
  try {
    parsed = JSON.parse(raw) as TargetConfig;
  } catch (err) {
    throw new CheckoutError('ERR_CONFIG_INVALID', `Invalid JSON in config: ${(err as Error).message}`);
  }

  validateConfig(parsed);
  return parsed;
}

export function validateConfig(cfg: TargetConfig): void {
  if (!cfg.browser?.userDataDir) {
    throw new CheckoutError('ERR_CONFIG_INVALID', 'browser.userDataDir is required');
  }
  if (!cfg.product?.url || !cfg.product.url.startsWith('http')) {
    throw new CheckoutError('ERR_CONFIG_INVALID', 'product.url must be a valid HTTP/HTTPS URL');
  }
  if (!Number.isInteger(cfg.product.quantity) || cfg.product.quantity < 1) {
    throw new CheckoutError('ERR_CONFIG_INVALID', 'product.quantity must be a positive integer');
  }
  if (typeof cfg.checkout?.maxPriceLimit !== 'number' || cfg.checkout.maxPriceLimit <= 0) {
    throw new CheckoutError('ERR_CONFIG_INVALID', 'checkout.maxPriceLimit must be > 0');
  }
  if (cfg.schedule?.enabled) {
    const ts = Date.parse(cfg.schedule.targetTime);
    if (Number.isNaN(ts)) {
      throw new CheckoutError('ERR_CONFIG_INVALID', 'schedule.targetTime must be a valid ISO timestamp');
    }
  }
  if (typeof cfg.safety?.dryRun !== 'boolean') {
    throw new CheckoutError('ERR_CONFIG_INVALID', 'safety.dryRun must be a boolean');
  }
}
