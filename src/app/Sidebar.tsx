import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronRight,
  Compass,
  Database,
  Layers,
  MapPin,
  Search,
  Settings,
  X,
  ChevronDown,
  Eye,
  EyeOff,
  Filter,
} from 'lucide-react';
import type { Category, Place } from '../domain/types';
import { useDomainStore, useMapStore, useUiStore } from '../stores/atlas';
import { SavedPlaces } from '../features/library/SavedPlaces';
import { Status } from './Status';
import { setAccountEntryTarget } from '../capabilities/extension-host';

export const CATEGORIES: { id: Category | 'all'; name: string }[] = [
  { id: 'all', name: 'All places' },
  { id: 'region', name: 'Regions' },
  { id: 'landmark', name: 'Landmarks' },
  { id: 'nature', name: 'Nature' },
  { id: 'transport', name: 'Transport' },
  { id: 'business', name: 'Businesses' },
  { id: 'personal', name: 'Personal' },
];

function LayerManager() {
  const layers = useMapStore((s) => s.layers);
  const ordered = [...layers].sort((a, b) => b.order - a.order);
  function move(id: string, direction: number) {
    const index = ordered.findIndex((l) => l.id === id);
    const neighbor = ordered[index + direction];
    const current = ordered[index];
    if (!neighbor || !current) return;
    useMapStore
      .getState()
      .setLayers(
        layers.map((layer) =>
          layer.id === id
            ? { ...layer, order: neighbor.order }
            : layer.id === neighbor.id
              ? { ...layer, order: current.order }
              : layer,
        ),
      );
  }
  return (
    <div className="layer-manager">
      <p className="panel-intro">
        Choose what appears on the map. Layers at the top draw above the others.
      </p>
      {ordered.map((layer, index) => (
        <div className="layer-row" key={layer.id}>
          <label>
            <input
              type="checkbox"
              checked={layer.visible}
              onChange={(e) =>
                useMapStore
                  .getState()
                  .setLayers(
                    layers.map((l) =>
                      l.id === layer.id ? { ...l, visible: e.target.checked } : l,
                    ),
                  )
              }
            />
            <span className="layer-dot" style={{ background: layer.style.color }} />
            <span>
              {layer.name}
              <small>{layer.description}</small>
            </span>
          </label>
          <div>
            <button
              className="icon-button"
              aria-label={`Raise ${layer.name}`}
              disabled={index === 0}
              onClick={() => move(layer.id, -1)}
            >
              <ArrowUp size={15} />
            </button>
            <button
              className="icon-button"
              aria-label={`Lower ${layer.name}`}
              disabled={index === ordered.length - 1}
              onClick={() => move(layer.id, 1)}
            >
              <ArrowDown size={15} />
            </button>
          </div>
        </div>
      ))}
      <p className="empty-state">
        The basemap is a community reconstruction. Unmapped areas remain unknown; positions are
        approximate.
      </p>
    </div>
  );
}

const REFERENCE_TAXONOMY = [
  { name: 'Regio’s', items: [] },
  { name: 'Belangrijk', items: ['Safehouses'] },
  { name: 'Missies', items: ['Random events'] },
  { name: 'Overvallen', items: ["Smash ’n’ Grabs", 'ATMs', 'Payday loans', 'Banks', 'Big banks', 'Illegal operations', 'Garages', 'Fences', 'Safes', "Randy’s Wish List", 'Vehicles for Moses'] },
  { name: 'Activiteiten', items: ['Fishing spots', 'Golf', 'Basketball hoops', 'Pool tables', 'Races', 'Shooting ranges', 'Arcade machines', 'Stunt jumps', 'Under the bridges', 'Knife flights', 'BASE jumps', 'Drone races', 'Gyms', 'Nightclubs', 'Meditation spots'] },
  { name: 'Verzamelobjecten', items: ['WAiNK landmarks', 'WAiNK sculptures', 'WAiNK curiosities', 'Book swaps', 'Magazines', 'Unique playlists', 'Murals', 'Meteorites', 'Ahol street art', "Kenton’s treasures", 'Underwater discoveries', 'Luxury watches', 'No Flusher tags', 'Find cars for Wyman'] },
  { name: 'Verzamelkaarten', items: ['NINE1NINE cards', 'Jack of Hearts cards', 'Delights cards', 'Vice City Flamingos cards', 'Vice City Narcos cards', 'Vice City Manatees cards', 'Vice City Club de Fútbol cards', 'Liberty City Swingers cards', 'Liberty City Penetrators cards', 'Liberty City Wrath cards', 'Los Santos Corkers cards', 'Los Santos Panic cards', 'Los Santos Pounders cards', 'Backyard Wrestling cards', "America’s Next Top Hooker cards", 'The Legends of Ratface cards', 'Right Wing: America’s Hero cards', 'ED Comics Universe cards'] },
  { name: 'Voertuigen & transport', items: ['Standout vehicles', 'Vehicle mod shops', "Pay ’n’ Sprays", 'Gas stations', 'Car washes', 'Electric chargers', 'Bus stops', 'Train stations', 'Ferry terminals', 'Public transport', 'Helipads', 'Rental vehicles'] },
  { name: 'Wapens', items: ['Unique weapons', 'Everyday', 'Premium', 'Hunting', 'Pawn', 'Ammu-Nation'] },
  { name: 'Stijl & winkels', items: ['Casual & street', 'Sportswear', 'Formal', 'Souvenir & swimwear', 'Thrift', 'Footwear', 'Hair & beauty', 'Tattoo parlors', 'Electronics', 'Clothing'] },
  { name: 'Eten & drinken', items: ['Convenience stores', 'Fast food', 'Cafes & takeout', 'Liquor stores', 'Bars', 'Street food'] },
  { name: 'Lokale plaatsen', items: ['Cities & towns', 'Marinas', 'Cinemas', 'Fire stations', 'Hospitals', 'Landmarks', 'Police stations'] },
] as const;

function tagKey(value: string) {
  return value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function CategoryBrowser({ places }: { places: Place[] }) {
  const filters = useUiStore((s) => s.filters);
  const layers = useMapStore((s) => s.layers);
  const [expanded, setExpanded] = useState<string[]>(['Belangrijk', 'Overvallen', 'Activiteiten', 'Verzamelobjecten', 'Verzamelkaarten', 'Voertuigen & transport', 'Lokale plaatsen']);
  const availableTags = useMemo(() => {
    const result = new Map<string, { tag: string; count: number }>();
    for (const place of places) for (const tag of place.tags) {
      const key = tagKey(tag);
      const entry = result.get(key);
      if (entry) entry.count += 1;
      else result.set(key, { tag, count: 1 });
    }
    return result;
  }, [places]);
  const total = places.length;
  const setAll = (visible: boolean) => useMapStore.getState().setLayers(layers.map((layer) => ({ ...layer, visible })));
  const selectTag = (tag: string | null) => useUiStore.getState().setFilters({ category: 'all', tag, favoritesOnly: false });
  return <section className="category-browser" aria-label="Locatiecategorieën">
    <div className="category-toolbar"><div><strong>Kaartcategorieën</strong><small>{total.toLocaleString()} locaties in eigen brondata</small></div>
      <div className="category-global-actions"><button type="button" onClick={() => setAll(true)} title="Toon alle kaartlagen"><Eye size={14}/> Alles</button><button type="button" onClick={() => setAll(false)} title="Verberg alle kaartlagen"><EyeOff size={14}/> Verberg</button></div></div>
    <button className={'category-all ' + (filters.category === 'all' && !filters.tag ? 'active' : '')} onClick={() => selectTag(null)}><Filter size={15}/> Alle locaties <b>{total.toLocaleString()}</b></button>
    {REFERENCE_TAXONOMY.map((group) => {
      const open = expanded.includes(group.name);
      const groupCount = group.name === 'Regio’s' ? places.filter((place) => place.category === 'region').length : group.items.reduce((sum, item) => sum + (availableTags.get(tagKey(item))?.count ?? 0), 0);
      return <div className="category-group" key={group.name}>
        <div className="category-heading">
          <button type="button" className="category-expand" aria-label={(open ? 'Vouw in ' : 'Vouw uit ') + group.name} onClick={() => setExpanded((old) => open ? old.filter((x) => x !== group.name) : [...old, group.name])}><ChevronDown size={14} className={open ? 'expanded' : ''}/></button>
          <button type="button" className="category-select" onClick={() => group.name === 'Regio’s' ? useUiStore.getState().setFilters({ category: 'region', tag: null, favoritesOnly: false }) : setExpanded((old) => open ? old.filter((x) => x !== group.name) : [...old, group.name])}><span>{group.name}</span><b>{groupCount.toLocaleString()}</b></button>
        </div>
        {open && group.items.length > 0 && <div className="category-sublist">{group.items.map((item) => {
          const match = availableTags.get(tagKey(item));
          const active = Boolean(match && filters.tag && tagKey(filters.tag) === tagKey(match.tag));
          return <button type="button" key={item} disabled={!match} className={'category-subitem ' + (active ? 'active' : '')} onClick={() => selectTag(active ? null : match?.tag ?? null)}>
            <span>{item}</span><small>{match ? match.count.toLocaleString() : 'Nog geen brondata'}</small>
          </button>;
        })}</div>}
      </div>;
    })}
    <p className="category-source-note">Categorieën en subcategorieën volgen de actuele GTA6MAP.IO-indeling. Aantallen worden alleen getoond wanneer een overeenkomstige tag in onze eigen kaartdata aanwezig is; ontbrekende gegevens worden niet ingevuld of geschat.</p>
  </section>;
}
function Results({ places }: { places: Place[] }) {
  const filters = useUiStore((s) => s.filters);
  const selectedId = useMapStore((s) => s.selectedId);
  const status = useDomainStore((s) => s.status);
  const [limit, setLimit] = useState(50);
  const resultList = useRef<HTMLDivElement>(null);
  const focusNextResult = useRef<number | null>(null);
  useEffect(() => setLimit(50), [filters]);
  useLayoutEffect(() => {
    const index = focusNextResult.current;
    if (index === null) return;
    focusNextResult.current = null;
    const result = resultList.current?.children.item(index);
    if (result instanceof HTMLButtonElement) result.focus();
  }, [limit]);
  function select(place: Place) {
    useMapStore.getState().select(place);
    if (window.innerWidth < 1000) useUiStore.getState().setSidebar(false);
  }
  return (
    <>
      <CategoryBrowser places={places} />
      <div className="filter-controls">
        <div className="row-between">
          <label className="check-label">
            <input type="checkbox" checked={filters.favoritesOnly}
              onChange={(e) => useUiStore.getState().setFilters({ favoritesOnly: e.target.checked })} />
            Favorieten
          </label>
          <select className="compact-select" aria-label="Bewijsfilter" value={filters.evidence}
            onChange={(e) => useUiStore.getState().setFilters({ evidence: e.target.value as 'all' | 'approximate' | 'uncertain' })}>
            <option value="all">Alle vermeldingen</option>
            <option value="approximate">Benoemde locaties</option>
            <option value="uncertain">Onzekere vermeldingen</option>
          </select>
        </div>
      </div>
      <div className="results-count">
        <span>{places.length.toLocaleString()} results</span>
        <button className="text-button" onClick={() => useUiStore.getState().resetFilters()}>
          Reset filters
        </button>
      </div>
      {status === 'loading' ? (
        <p className="empty-state">Loading the public catalogue…</p>
      ) : !places.length ? (
        <p className="empty-state">
          No places match these filters. Try another name, region or tag.
        </p>
      ) : (
        <div ref={resultList} className="place-results" aria-label="Search results">
          {places.slice(0, limit).map((place) => (
            <button
              className={`place-result ${selectedId === place.id ? 'active' : ''}`}
              key={place.id}
              onClick={() => select(place)}
            >
              <MapPin size={19} />
              <span>
                <strong>{place.title || 'Unnamed entry'}</strong>
                <small>
                  {!place.position
                    ? 'Unpositioned'
                    : place.evidence === 'personal'
                      ? 'Personal marker'
                      : place.category === 'region'
                        ? 'Region · approximate'
                        : place.evidence === 'uncertain'
                          ? 'Uncertain · approximate'
                          : `${place.category} · approximate`}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
      {places.length > limit && (
        <button
          className="load-more"
          onClick={(event) => {
            // Keyboard activation would otherwise leave focus after the new results.
            if (event.detail === 0) focusNextResult.current = limit;
            setLimit((n) => n + 50);
          }}
        >
          Show next {Math.min(50, places.length - limit)} places
        </button>
      )}
    </>
  );
}

export function Sidebar({ places }: { places: Place[] }) {
  const tab = useUiStore((s) => s.tab);
  const open = useUiStore((s) => s.sidebarOpen);
  const query = useUiStore((s) => s.filters.query);
  return (
    <aside className="sidebar" data-open={open} aria-label="Atlas sidebar">
      <header className="brand-header">
        <div>
          <h1>LEONIDA ATLAS</h1>
          <p>SOCIALBOOST  •  GTA VI COMMUNITY ATLAS</p>
        </div>
        <button
          className="icon-button mobile-only"
          aria-label="Close sidebar"
          onClick={() => useUiStore.getState().setSidebar(false)}
        >
          <X size={21} />
        </button>
      </header>
      <div className="search-field">
        <Search size={18} />
        <input
          id="atlas-search"
          type="search"
          maxLength={250}
          placeholder="Search places, regions, tags"
          aria-label="Search places, regions, tags"
          value={query}
          onChange={(e) => {
            useUiStore.getState().setFilters({ query: e.target.value });
            useUiStore.getState().setTab('explore');
          }}
        />
        <kbd>/</kbd>
      </div>
      <nav className="sidebar-tabs" aria-label="Atlas tools">
        {(
          [
            { id: 'explore', name: 'Explore', icon: Compass },
            { id: 'layers', name: 'Layers', icon: Layers },
            { id: 'saved', name: 'Saved', icon: Bookmark },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            className={tab === item.id ? 'active' : ''}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => useUiStore.getState().setTab(item.id)}
          >
            <item.icon size={18} />
            {item.name}
          </button>
        ))}
      </nav>
      <div className="sidebar-content">
        {tab === 'explore' ? (
          <Results places={places} />
        ) : tab === 'layers' ? (
          <LayerManager />
        ) : (
          <SavedPlaces />
        )}
      </div>
      <footer className="sidebar-footer">
        <div ref={setAccountEntryTarget} data-atlas-account-slot />
        <Status />
        <div className="button-row">
          <button className="button" onClick={(event) => {
              event.currentTarget.focus();
              useUiStore.getState().setDialog('settings');
            }}>
            <Settings size={17} />
            Settings
          </button>
          <button className="button" onClick={(event) => {
              event.currentTarget.focus();
              useUiStore.getState().setDialog('backup');
            }}>
            <Database size={17} />
            Backup
          </button>
        </div>
      </footer>
    </aside>
  );
}
