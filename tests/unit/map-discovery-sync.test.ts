import { describe, expect, it } from 'vitest';
import type { Place } from '../../src/domain/types';
import {
  atlasDiscoveryId,
  hasScopedDiscovery,
  scopedDiscoveryPatch,
} from '../../src/features/map/discovery-sync';

const place = (overrides: Partial<Place> = {}): Place => ({
  id: 'L123',
  title: 'Test location',
  description: '',
  category: 'landmark',
  position: { x: 1, y: 2 },
  layerId: 'community',
  tags: [],
  region: '',
  source: { title: '', url: '' },
  evidence: 'approximate',
  ...overrides,
});

describe('Atlas account discovery identity', () => {
  it('namespaces stable positioned Atlas IDs', () => {
    expect(atlasDiscoveryId(place())).toBe('atlas:L123');
  });

  it('does not award discovery XP for regions, personal markers or unpositioned records', () => {
    expect(atlasDiscoveryId(place({ id: 'region:vice-city' }))).toBeNull();
    expect(atlasDiscoveryId(place({ evidence: 'personal', id: 'L999' }))).toBeNull();
    expect(atlasDiscoveryId(place({ position: null }))).toBeNull();
  });

  it('keeps discovery state separate by game scope and character', () => {
    const patch = scopedDiscoveryPatch('story_mode', 'jason', 'atlas:L123');
    expect(patch['discovered-scoped'].story_mode?.jason).toEqual(['atlas:L123']);
    expect(patch['discovered-scoped'].story_mode?.lucia).toBeUndefined();
    expect(patch['discovered-scoped'].gta_online).toBeUndefined();
  });

  it('recognizes only the selected character and scope as discovered', () => {
    const state = { story_mode: { jason: ['atlas:L123'], lucia: [], shared: [] }, gta_online: { jason: [], lucia: [], shared: [] } };
    expect(hasScopedDiscovery(state, 'story_mode', 'jason', 'atlas:L123')).toBe(true);
    expect(hasScopedDiscovery(state, 'story_mode', 'lucia', 'atlas:L123')).toBe(false);
    expect(hasScopedDiscovery(state, 'gta_online', 'jason', 'atlas:L123')).toBe(false);
  });
});
