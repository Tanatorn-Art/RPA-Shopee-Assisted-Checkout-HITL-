import readline from 'node:readline';
import type { Page } from 'playwright';
import type { TargetConfig } from '../types/index.js';
import { Logger } from './logger.js';

export interface HotkeyHandlers {
  onStart?: () => void;
  onManualResume?: () => void;
  onEmergencyStop: () => void;
}

/**
 * Registers hotkeys in both the terminal (stdin) and the Playwright browser page.
 * Defaults: F8 = Start, F9 = Manual Resume, Escape = Emergency Stop.
 */
export function setupHotkeys(
  page: Page,
  config: TargetConfig,
  logger: Logger,
  handlers: HotkeyHandlers
): () => void {
  const { start, manualResume, emergencyStop } = config.humanInTheLoop.hotkeys;

  // 1. Browser page key listener via exposed binding
  const bindingName = '__shopeeHitlHotkey';
  page
    .exposeFunction(bindingName, (key: string) => {
      dispatchKey(key, start, manualResume, emergencyStop, logger, handlers);
    })
    .then(() =>
      page.addInitScript((fnName) => {
        window.addEventListener('keydown', (e) => {
          if (['F8', 'F9', 'Escape'].includes(e.key)) {
            (window as unknown as Record<string, (k: string) => void>)[fnName]?.(e.key);
          }
        });
      }, bindingName)
    )
    .catch(() => {
      // Ignore if page closed
    });

  // 2. Terminal stdin keypress listener
  let stdinCleanup = () => {};
  if (process.stdin.isTTY) {
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    const onKeypress = (_str: string, key: readline.Key) => {
      if (key.ctrl && key.name === 'c') {
        handlers.onEmergencyStop();
        return;
      }
      const mapped = mapReadlineKey(key);
      if (mapped) {
        dispatchKey(mapped, start, manualResume, emergencyStop, logger, handlers);
      }
    };
    process.stdin.on('keypress', onKeypress);
    stdinCleanup = () => {
      process.stdin.off('keypress', onKeypress);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
      }
    };
  }

  return stdinCleanup;
}

function mapReadlineKey(key: readline.Key): string | null {
  if (!key?.name) return null;
  if (key.name === 'f8') return 'F8';
  if (key.name === 'f9') return 'F9';
  if (key.name === 'escape') return 'Escape';
  return null;
}

function dispatchKey(
  key: string,
  startKey: string,
  resumeKey: string,
  stopKey: string,
  logger: Logger,
  handlers: HotkeyHandlers
): void {
  if (key.toLowerCase() === stopKey.toLowerCase()) {
    logger.warn(`Emergency Stop hotkey (${stopKey}) pressed!`);
    handlers.onEmergencyStop();
  } else if (key.toLowerCase() === resumeKey.toLowerCase()) {
    logger.info(`Manual Resume hotkey (${resumeKey}) pressed.`);
    handlers.onManualResume?.();
  } else if (key.toLowerCase() === startKey.toLowerCase()) {
    logger.info(`Start hotkey (${startKey}) pressed.`);
    handlers.onStart?.();
  }
}
