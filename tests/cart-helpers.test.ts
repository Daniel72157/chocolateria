import { describe, expect, it } from 'vitest';
import { deliveryFeeFor } from '../src/lib/cart-helpers';

describe('deliveryFeeFor', () => {
  const s = { delivery_fee: 6000, free_delivery_from: 80000 };
  it('cobra el domicilio por debajo del mínimo para envío gratis', () => expect(deliveryFeeFor(s, 50000)).toBe(6000));
  it('es gratis desde el mínimo', () => expect(deliveryFeeFor(s, 80000)).toBe(0));
  it('no cobra si se recoge en la tienda', () => expect(deliveryFeeFor(s, 10000, false)).toBe(0));
  it('sin mínimo configurado, siempre cobra', () => expect(deliveryFeeFor({ delivery_fee: 5000, free_delivery_from: null }, 999999)).toBe(5000));
});
