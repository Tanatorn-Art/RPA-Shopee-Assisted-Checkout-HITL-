import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { StateMachine } from '../src/core/stateMachine.js';
import { Logger } from '../src/utils/logger.js';

function createTempLogger(): Logger {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopee-hitl-test-'));
  return new Logger(dir);
}

describe('StateMachine', () => {
  it('follows the happy path from IDLE to COMPLETED', () => {
    const fsm = new StateMachine(createTempLogger());
    expect(fsm.state).toBe('IDLE');
    fsm.transition('PRE_WARM');
    fsm.transition('WAIT_FOR_TRIGGER');
    fsm.transition('SELECT_AND_BUY');
    fsm.transition('CHECKOUT_PREP');
    fsm.transition('PLACE_ORDER');
    fsm.transition('PAYMENT_HANDOFF');
    fsm.transition('COMPLETED');
    expect(fsm.state).toBe('COMPLETED');
  });

  it('remembers previousActiveState when pausing for human check and recovers', () => {
    const fsm = new StateMachine(createTempLogger());
    fsm.transition('PRE_WARM');
    fsm.transition('WAIT_FOR_TRIGGER');
    fsm.transition('SELECT_AND_BUY');
    fsm.transition('PAUSED_HUMAN_CHECK', 'CAPTCHA detected');

    expect(fsm.previousActiveState).toBe('SELECT_AND_BUY');
    fsm.transition('CONTEXT_RECOVERY');
    fsm.transition('CHECKOUT_PREP');
    expect(fsm.state).toBe('CHECKOUT_PREP');
  });

  it('aborts immediately and blocks further transitions', () => {
    const fsm = new StateMachine(createTempLogger());
    fsm.transition('PRE_WARM');
    fsm.abort('User pressed ESC');

    expect(fsm.isAborted).toBe(true);
    expect(fsm.state).toBe('ABORTED');
    expect(fsm.signal.aborted).toBe(true);
    expect(() => fsm.transition('WAIT_FOR_TRIGGER')).toThrowError(/aborted/i);
  });

  it('rejects invalid state transitions', () => {
    const fsm = new StateMachine(createTempLogger());
    expect(() => fsm.transition('PLACE_ORDER')).toThrowError(/Invalid FSM transition/);
  });
});
