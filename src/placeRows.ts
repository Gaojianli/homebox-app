import type { Place } from './api';

// The API supplies rows in tree order, with parents before their children.
export function visiblePlaces(places: Place[], expandedIds: ReadonlySet<string>, query: string) {
  const term = query.trim().toLowerCase();
  if (term) {
    const included = new Set<string>();
    for (let index = places.length - 1; index >= 0; index--) {
      const place = places[index];
      if (included.has(place.id) || place.path.toLowerCase().includes(term)) {
        included.add(place.id);
        if (place.parentId) included.add(place.parentId);
      }
    }
    return places.filter((place) => included.has(place.id));
  }
  const visible: Place[] = [];
  let hiddenBelow = Infinity;
  for (const place of places) {
    if (place.depth > hiddenBelow) continue;
    visible.push(place);
    hiddenBelow = expandedIds.has(place.id) ? Infinity : place.depth;
  }
  return visible;
}
