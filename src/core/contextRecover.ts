import type { Page } from 'playwright';
import { classifyPage } from '../detectors/pageClassifier.js';
import type { FsmState, PageKind } from '../types/index.js';
import { Logger } from '../utils/logger.js';

/**
 * Maps a detected PageKind to the appropriate FSM state after human verification completes.
 */
export function mapPageKindToNextState(kind: PageKind, fallbackState: FsmState): FsmState {
  switch (kind) {
    case 'HUMAN_CHECK':
      return 'PAUSED_HUMAN_CHECK';
    case 'PRODUCT':
    case 'CART':
      return 'SELECT_AND_BUY';
    case 'CHECKOUT':
      return 'CHECKOUT_PREP';
    case 'PAYMENT':
      return 'PAYMENT_HANDOFF';
    default:
      return fallbackState;
  }
}

export async function recoverContextState(
  page: Page,
  fallbackState: FsmState,
  logger: Logger
): Promise<FsmState> {
  const kind = await classifyPage(page);
  const next = mapPageKindToNextState(kind, fallbackState);
  logger.info(`CONTEXT_RECOVERY: detected page=${kind} (url=${page.url()}) -> nextState=${next}`, 'CONTEXT_RECOVERY');
  return next;
}
