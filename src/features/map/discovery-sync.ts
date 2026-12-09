import type { Place } from '../../domain/types';

export type DiscoveryGameScope = 'story_mode' | 'gta_online';
export type DiscoveryCharacter = 'jason' | 'lucia' | 'shared';
export type ScopedDiscoveries = Partial<Record<DiscoveryGameScope, Partial<Record<DiscoveryCharacter, string[]>>>>;

/**
 * Atlas GTADB IDs are stable and independently audited. Namespace them so they
 * cannot collide with legacy encyclopedia refs such as locations/vice-city.
 * Only positioned catalogue records are eligible; personal markers and
 * unpositioned records never generate account XP.
 */
export function atlasDiscoveryId(place: Pick<Place, 'id' | 'position' | 'evidence'>): string | null {
  if (place.evidence === 'personal' || !place.position || !/^L\\d+$/.test(place.id)) return null;
  return `atlas:${place.id}`;
}

export function hasScopedDiscovery(
  discoveries: ScopedDiscoveries | undefined,
  scope: DiscoveryGameScope,
  character: DiscoveryCharacter,
  canonicalId: string,
): boolean {
  const values = discoveries?.[scope]?.[character];
  return Array.isArray(values) && values.includes(canonicalId);
}

export function scopedDiscoveryPatch(
  scope: DiscoveryGameScope,
  character: DiscoveryCharacter,
  canonicalId: string,
): { 'discovered-scoped': Record<DiscoveryGameScope, Partial<Record<DiscoveryCharacter, string[]>>> } {
  return {
    'discovered-scoped': {
      [scope]: { [character]: [canonicalId] },
    } as Record<DiscoveryGameScope, Partial<Record<DiscoveryCharacter, string[]>>>,
  };
}
