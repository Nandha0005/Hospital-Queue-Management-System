/**
 * Calculates the estimated wait time for a patient at a given queue position.
 *
 * @param position - The patient's position in the queue (1-based)
 * @param avgMinutes - Average consultation duration in minutes
 * @returns Estimated wait time in minutes (0 for position 1)
 */
export function calcEstimatedWait(position: number, avgMinutes: number): number {
  if (position <= 1) return 0;
  return Math.ceil((position - 1) * avgMinutes);
}
