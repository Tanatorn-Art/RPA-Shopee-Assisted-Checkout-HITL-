import { describe, expect, it } from 'vitest';
import { assertPriceWithinLimit, parsePriceThb } from '../src/actions/checkoutActions.js';
import { CheckoutError } from '../src/types/index.js';

describe('Price Guard', () => {
  it('parses formatted THB prices accurately', () => {
    expect(parsePriceThb('฿15,900')).toBe(15900);
    expect(parsePriceThb('฿1,299.50')).toBe(1299.5);
    expect(parsePriceThb('499')).toBe(499);
  });

  it('throws on unparseable price text', () => {
    expect(() => parsePriceThb('N/A')).toThrowError(CheckoutError);
  });

  it('allows prices within or equal to maxPriceLimit', () => {
    expect(() => assertPriceWithinLimit(15900, 15900)).not.toThrow();
    expect(() => assertPriceWithinLimit(12000, 15900)).not.toThrow();
  });

  it('throws ERR_PRICE_EXCEEDED when price exceeds maxPriceLimit', () => {
    try {
      assertPriceWithinLimit(15901, 15900);
      expect.unreachable('Should have thrown ERR_PRICE_EXCEEDED');
    } catch (err) {
      expect(err).toBeInstanceOf(CheckoutError);
      expect((err as CheckoutError).code).toBe('ERR_PRICE_EXCEEDED');
    }
  });
});
