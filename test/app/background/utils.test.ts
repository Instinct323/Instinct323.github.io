import { expect, it } from 'vitest';
import { randomRange } from '../../../src/app/background/utils';

it('supports fixed star sizes', () => {
  expect(randomRange(2, 2)).toBe(2);
});
