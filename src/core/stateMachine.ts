import { CheckoutError, FsmState } from '../types/index.js';
import { Logger } from '../utils/logger.js';

const VALID_TRANSITIONS: Record<FsmState, FsmState[]> = {
  IDLE: ['PRE_WARM', 'ABORTED'],
  PRE_WARM: ['WAIT_FOR_TRIGGER', 'PAUSED_HUMAN_CHECK', 'ABORTED'],
  WAIT_FOR_TRIGGER: ['SELECT_AND_BUY', 'PAUSED_HUMAN_CHECK', 'ABORTED'],
  SELECT_AND_BUY: ['CHECKOUT_PREP', 'PAUSED_HUMAN_CHECK', 'ABORTED'],
  PAUSED_HUMAN_CHECK: ['CONTEXT_RECOVERY', 'ABORTED'],
  CONTEXT_RECOVERY: ['SELECT_AND_BUY', 'CHECKOUT_PREP', 'PLACE_ORDER', 'PAYMENT_HANDOFF', 'PAUSED_HUMAN_CHECK', 'ABORTED'],
  CHECKOUT_PREP: ['PLACE_ORDER', 'PAUSED_HUMAN_CHECK', 'ABORTED'],
  PLACE_ORDER: ['PAYMENT_HANDOFF', 'COMPLETED', 'PAUSED_HUMAN_CHECK', 'ABORTED'],
  PAYMENT_HANDOFF: ['COMPLETED', 'ABORTED'],
  COMPLETED: [],
  ABORTED: [],
};

export class StateMachine {
  private currentState: FsmState = 'IDLE';
  private resumeFromHumanCheckState: FsmState = 'SELECT_AND_BUY';
  private aborted = false;
  private abortReason = '';
  private readonly abortController = new AbortController();

  constructor(private readonly logger: Logger) {}

  get state(): FsmState {
    return this.currentState;
  }

  get isAborted(): boolean {
    return this.aborted;
  }

  get signal(): AbortSignal {
    return this.abortController.signal;
  }

  get previousActiveState(): FsmState {
    return this.resumeFromHumanCheckState;
  }

  transition(next: FsmState, reason?: string): void {
    if (this.aborted && next !== 'ABORTED') {
      throw new CheckoutError('ERR_ABORTED_BY_USER', `Cannot transition to ${next}: machine is aborted (${this.abortReason})`);
    }

    const allowed = VALID_TRANSITIONS[this.currentState];
    if (!allowed.includes(next)) {
      throw new CheckoutError(
        'ERR_UNEXPECTED',
        `Invalid FSM transition: ${this.currentState} -> ${next}`
      );
    }

    if (next === 'PAUSED_HUMAN_CHECK' && this.currentState !== 'PAUSED_HUMAN_CHECK') {
      this.resumeFromHumanCheckState = this.currentState;
    }

    const prev = this.currentState;
    this.currentState = next;
    this.logger.info(`State transition: ${prev} -> ${next}${reason ? ` (${reason})` : ''}`, next);
  }

  abort(reason: string): void {
    if (this.aborted) return;
    this.aborted = true;
    this.abortReason = reason;
    this.abortController.abort(reason);
    if (this.currentState !== 'COMPLETED' && this.currentState !== 'ABORTED') {
      this.currentState = 'ABORTED';
    }
    this.logger.warn(`FSM Aborted: ${reason}`, 'ABORTED', 'ERR_ABORTED_BY_USER');
  }

  ensureNotAborted(): void {
    if (this.aborted) {
      throw new CheckoutError('ERR_ABORTED_BY_USER', this.abortReason || 'Aborted');
    }
  }
}
