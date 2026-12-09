import * as path from 'path';
import { compareWithLastTime, type ComparableSet, type OverloadComparison } from './progressive-overload';
import fixture from './progressive-overload.cases.json';

/**
 * The mobile app mirrors the overload rule so it can celebrate mid-workout without a network round trip. This keeps
 * the mirror in step: both implementations must give the same answer for every shared case.
 *
 * The mirror is loaded at runtime rather than imported, so the API's TypeScript build never compiles mobile code
 * (an import would move the build output under dist/api/ and break `node dist/main`).
 */
const MOBILE_MIRROR = path.resolve(__dirname, '../../../../../mobile/src/lib/progressive-overload');
const mobile = jest.requireActual<{
  compareWithLastTime: (current: ComparableSet[], previous: ComparableSet[] | null) => OverloadComparison;
}>(MOBILE_MIRROR);

describe('progressive overload: mobile mirror parity', () => {
  it.each(fixture.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(mobile.compareWithLastTime(c.current, c.previous)).toEqual(compareWithLastTime(c.current, c.previous));
    expect(mobile.compareWithLastTime(c.current, c.previous)).toEqual(c.expected);
  });
});
