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

function CategoryBrowser({ places }: { places: Place[] }) {
  const filters = useUiStore((s) => s.filters);
  const layers = useMapStore((s) => s.layers);
  const [expanded, setExpanded] = useState<string[]>(['landmark', 'nature', 'transport', 'business']);
  const names: Record<Category, string> = { region: 'Regio’s', landmark: 'Landmarks', nature: 'Natuur', transport: 'Transport', business: 'Bedrijven & voorzieningen', personal: 'Eigen markers' };
  const groups = useMemo(() => {
    const result = new Map<Category, Map<string, number>>();
    (Object.keys(names) as Category[]).forEach((category) => result.set(category, new Map()));
    for (const place of places) for (const tag of (place.tags.length ? place.tags : ['Overig'])) {
      const bucket = result.get(place.category)!; bucket.set(tag, (bucket.get(tag) ?? 0) + 1);
    }
    return result;
  }, [places]);
  const total = places.length;
  const setAll = (visible: boolean) => useMapStore.getState().setLayers(layers.map((layer) => ({ ...layer, visible })));
  return <section className="category-browser" aria-label="Locatiecategorieën">
    <div className="category-toolbar"><div><strong>Kaartlagen</strong><small>{total.toLocaleString()} locaties in catalogus</small></div>
      <div className="category-global-actions"><button onClick={() => setAll(true)} title="Toon alle kaartlagen"><Eye size={14}/> Alles</button><button onClick={() => setAll(false)} title="Verberg alle kaartlagen"><EyeOff size={14}/> Verberg</button></div></div>
    <button className={'category-all ' + (filters.category === 'all' && !filters.tag ? 'active' : '')} onClick={() => useUiStore.getState().setFilters({ category: 'all', tag: null, favoritesOnly: false })}><Filter size={15}/> Alle locaties <b>{total.toLocaleString()}</b></button>
    {(Object.keys(names) as Category[]).map((category) => {
      const tags = [...(groups.get(category) ?? new Map())].sort((a,b) => a[0].localeCompare(b[0], 'nl'));
      const count = places.filter((place) => place.category === category).length; const open = expanded.includes(category);
      const active = filters.category === category && !filters.tag;
      return <div className="category-group" key={category}><div className={'category-heading ' + (active ? 'active' : '')}>
        <button className="category-expand" aria-label={(open ? 'Vouw in ' : 'Vouw uit ') + names[category]} onClick={() => setExpanded((old) => open ? old.filter((x) => x !== category) : [...old, category])}><ChevronDown size={14} className={open ? 'expanded' : ''}/></button>
        <button className="category-select" onClick={() => useUiStore.getState().setFilters({ category: active ? 'all' : category, tag: null, favoritesOnly: false })}><span>{names[category]}</span><b>{count.toLocaleString()}</b></button></div>
        {open && <div className="category-sublist">{tags.length ? tags.map(([tag, amount]) => <button key={tag} className={'category-subitem ' + (filters.category === category && filters.tag === tag ? 'active' : '')} onClick={() => useUiStore.getState().setFilters({ category, tag: filters.tag === tag && filters.category === category ? null : tag, favoritesOnly: false })}><span>{tag.replaceAll('_', ' ')}</span><small>{amount.toLocaleString()}</small></button>) : <p className="category-empty">Nog geen locaties in de huidige brondata.</p>}</div>}
      </div>;
    })}
    <p className="category-source-note">Subcategorieën en aantallen komen uitsluitend uit bestaande GTADB-tags. Lege categorieën zijn nog niet onderbouwd met brondata.</p>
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
      <div className="filter-controls">
        <label htmlFor="category">Browse categories</label>
        <select
          id="category"
          value={filters.category}
          onChange={(e) =>
            useUiStore.getState().setFilters({ category: e.target.value as Category | 'all', tag: null })
          }
        >
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="row-between">
          <label className="check-label">
            <input
              type="checkbox"
              checked={filters.favoritesOnly}
              onChange={(e) =>
                useUiStore.getState().setFilters({ favoritesOnly: e.target.checked })
              }
            />
            Favorites
          </label>
          <select
            className="compact-select"
            aria-label="Evidence filter"
            value={filters.evidence}
            onChange={(e) =>
              useUiStore
                .getState()
                .setFilters({ evidence: e.target.value as 'all' | 'approximate' | 'uncertain' })
            }
          >
            <option value="all">All evidence</option>
            <option value="approximate">Named entries</option>
            <option value="uncertain">Uncertain entries</option>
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
