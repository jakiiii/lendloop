/** Date-only, UTC, inclusive borrowing interval. Independent of Convex and UI. */
export class LoanDateRange {
  static readonly DAY_MS = 86_400_000;
  private constructor(
    readonly start: number,
    readonly end: number,
  ) {}

  static requested(start: number, end: number, now: number): LoanDateRange {
    const day = LoanDateRange.DAY_MS;
    const utcToday = Math.floor(now / day) * day;
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start % day !== 0 ||
      end % day !== 0 ||
      start < utcToday ||
      end < start ||
      end - start > 90 * day ||
      start > now + 365 * day
    ) {
      throw new RangeError("Select a valid date range (maximum 91 days).");
    }
    return new LoanDateRange(start, end);
  }

  static overlaps(a: number, b: number, c: number, d: number): boolean {
    return a <= d && c <= b;
  }
}
