import { compareWithLastTime, type ComparableSet, type OverloadComparison } from './progressive-overload';
import fixture from './progressive-overload.cases.json';

interface OverloadCase {
  name: string;
  previous: ComparableSet[] | null;
  current: ComparableSet[];
  expected: OverloadComparison;
}

describe('compareWithLastTime', () => {
  it.each((fixture.cases as OverloadCase[]).map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(compareWithLastTime(c.current, c.previous)).toEqual(c.expected);
  });

  it('treats an empty previous list as the baseline', () => {
    expect(compareWithLastTime([{ reps: 5, durationSeconds: null, weightKg: 20 }], []).result).toBe('BASELINE');
  });
});
