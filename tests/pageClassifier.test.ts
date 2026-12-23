import { describe, expect, it } from 'vitest';
import { mapPageKindToNextState } from '../src/core/contextRecover.js';
import { classifyUrl } from '../src/detectors/pageClassifier.js';

describe('Page Classifier & Context Recovery', () => {
  it('classifies Shopee URLs correctly', () => {
    expect(classifyUrl('https://shopee.co.th/verify/captcha?foo=1')).toBe('HUMAN_CHECK');
    expect(classifyUrl('https://shopee.co.th/buyer/login')).toBe('LOGIN');
    expect(classifyUrl('https://shopee.co.th/Example-Phone-i.12345.67890')).toBe('PRODUCT');
    expect(classifyUrl('https://shopee.co.th/cart')).toBe('CART');
    expect(classifyUrl('https://shopee.co.th/checkout')).toBe('CHECKOUT');
    expect(classifyUrl('https://shopee.co.th/payment/promptpay')).toBe('PAYMENT');
  });

  it('maps PageKind to the right FSM recovery state', () => {
    expect(mapPageKindToNextState('CHECKOUT', 'SELECT_AND_BUY')).toBe('CHECKOUT_PREP');
    expect(mapPageKindToNextState('PRODUCT', 'CHECKOUT_PREP')).toBe('SELECT_AND_BUY');
    expect(mapPageKindToNextState('PAYMENT', 'CHECKOUT_PREP')).toBe('PAYMENT_HANDOFF');
    expect(mapPageKindToNextState('HUMAN_CHECK', 'SELECT_AND_BUY')).toBe('PAUSED_HUMAN_CHECK');
    expect(mapPageKindToNextState('UNKNOWN', 'SELECT_AND_BUY')).toBe('SELECT_AND_BUY');
  });
});
