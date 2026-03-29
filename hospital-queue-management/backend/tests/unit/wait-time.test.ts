import { calcEstimatedWait } from '../../src/utils/waitTime';

describe('calcEstimatedWait', () => {
  it('returns 0 for position 1', () => {
    expect(calcEstimatedWait(1, 10)).toBe(0);
  });

  it('returns 0 for position <= 1 (edge: 0)', () => {
    expect(calcEstimatedWait(0, 10)).toBe(0);
  });

  it('returns avgMinutes for position 2', () => {
    expect(calcEstimatedWait(2, 10)).toBe(10);
  });

  it('returns ceil((position-1) * avgMinutes) for position 3 with 10 min avg', () => {
    expect(calcEstimatedWait(3, 10)).toBe(20);
  });

  it('applies ceiling for fractional results', () => {
    // position 2, avgMinutes 7.5 → ceil(1 * 7.5) = 8
    expect(calcEstimatedWait(2, 7.5)).toBe(8);
  });

  it('handles large positions correctly', () => {
    // position 11, avgMinutes 10 → ceil(10 * 10) = 100
    expect(calcEstimatedWait(11, 10)).toBe(100);
  });

  it('returns 0 when avgMinutes is 0', () => {
    expect(calcEstimatedWait(5, 0)).toBe(0);
  });
});
