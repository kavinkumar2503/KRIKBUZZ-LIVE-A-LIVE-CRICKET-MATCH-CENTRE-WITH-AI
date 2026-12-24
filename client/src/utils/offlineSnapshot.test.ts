import { beforeEach, describe, expect, it } from 'vitest';
import { loadSnapshot, saveSnapshot, type MatchSnapshot } from './offlineSnapshot';

describe('offline scorecard snapshot', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns what was saved', () => {
    const snapshot = { match: { id: 'demo' }, scoreboard: { lastSeq: 7 }, balls: [] } as unknown as MatchSnapshot;
    saveSnapshot('demo', snapshot);
    expect(loadSnapshot('demo')).toEqual(snapshot);
  });

  it('ignores missing or damaged data', () => {
    expect(loadSnapshot('demo')).toBeNull();
    localStorage.setItem('krikbuzz:scorecard:demo', '{bad');
    expect(loadSnapshot('demo')).toBeNull();
  });
});
