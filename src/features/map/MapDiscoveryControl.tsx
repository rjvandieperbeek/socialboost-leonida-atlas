import { useEffect, useState } from 'react';
import { Check, LockKeyhole, MapPinned } from 'lucide-react';
import type { Place } from '../../domain/types';
import {
  atlasDiscoveryId,
  hasScopedDiscovery,
  scopedDiscoveryPatch,
  type DiscoveryCharacter,
  type DiscoveryGameScope,
  type ScopedDiscoveries,
} from './discovery-sync';
import './discovery.css';

type ApiEnvelope<T> = { ok?: boolean; data?: T; error?: { message?: string } };
type SessionData = { authenticated: boolean; csrfToken: string };
type ProgressData = { progress: { 'discovered-scoped'?: ScopedDiscoveries }; revision: number };
type SaveData = { xpAwarded: number };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: { Accept: 'application/json', ...(init?.headers ?? {}) },
  });
  const body = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !body.ok || !body.data) {
    throw new Error(body.error?.message || 'De accountvoortgang kon niet worden geladen.');
  }
  return body.data;
}

export default function MapDiscoveryControl({ place }: { place: Place }) {
  const canonicalId = atlasDiscoveryId(place);
  const [scope, setScope] = useState<DiscoveryGameScope>(() => {
    try { return localStorage.getItem('sb-ph-game-mode') === 'gta_online' ? 'gta_online' : 'story_mode'; }
    catch { return 'story_mode'; }
  });
  const [character, setCharacter] = useState<DiscoveryCharacter>(() => {
    try {
      const saved = localStorage.getItem('sb-ph-story-character');
      return saved === 'lucia' || saved === 'shared' ? saved : 'jason';
    } catch { return 'jason'; }
  });
  const [status, setStatus] = useState<'loading' | 'ready' | 'signed-out' | 'error'>('loading');
  const [csrfToken, setCsrfToken] = useState('');
  const [discovered, setDiscovered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!canonicalId) return;
      setStatus('loading');
      setMessage('');
      try {
        const session = await api<SessionData>('/api/v1/session');
        if (!active) return;
        setCsrfToken(session.csrfToken);
        if (!session.authenticated) {
          setStatus('signed-out');
          return;
        }
        const data = await api<ProgressData>('/api/v1/progress');
        if (!active) return;
        setDiscovered(hasScopedDiscovery(data.progress?.['discovered-scoped'], scope, character, canonicalId));
        setStatus('ready');
      } catch {
        if (active) setStatus('error');
      }
    }
    void load();
    return () => { active = false; };
  }, [canonicalId, scope, character]);

  async function markDiscovered() {
    if (!canonicalId || !csrfToken || busy) return;
    setBusy(true);
    setMessage('');
    try {
      // Read the latest revision immediately before writing. The API performs a
      // server-side union merge and awards XP idempotently per account + game scope.
      for (let attempt = 0; attempt < 2; attempt++) {
        const current = await api<ProgressData>('/api/v1/progress');
        if (hasScopedDiscovery(current.progress?.['discovered-scoped'], scope, character, canonicalId)) {
          setDiscovered(true);
          setMessage('Deze locatie was al ontdekt voor dit personage.');
          return;
        }
        const response = await fetch('/api/v1/progress', {
          method: 'PUT',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken,
          },
          body: JSON.stringify({
            expectedRevision: current.revision,
            progress: scopedDiscoveryPatch(scope, character, canonicalId),
          }),
        });
        const body = (await response.json()) as ApiEnvelope<SaveData>;
        if (response.status === 409 && attempt === 0) continue;
        if (!response.ok || !body.ok || !body.data) {
          throw new Error(body.error?.message || 'Ontdekken is niet opgeslagen. Probeer opnieuw.');
        }
        setDiscovered(true);
        setMessage(body.data.xpAwarded > 0
          ? `Ontdekt! +${body.data.xpAwarded} XP toegevoegd aan je account.`
          : 'Ontdekt! Voor deze locatie was de account-XP al eerder verdiend.');
        return;
      }
      throw new Error('Je account is ondertussen gewijzigd. Probeer het nog een keer.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Er ging iets mis bij het opslaan.');
    } finally {
      setBusy(false);
    }
  }

  if (!canonicalId) return null;

  return (
    <section className="atlas-discovery" aria-label="SocialBoost ontdekking">
      <div className="atlas-discovery-heading">
        <MapPinned size={18} />
        <div>
          <strong>SocialBoost ontdekking</strong>
          <small>Bewaar je ontdekking in je account en verdien XP.</small>
        </div>
      </div>
      {status === 'signed-out' ? (
        <a className="atlas-discovery-login" href="/#/players">
          <LockKeyhole size={15} /> Log in om deze locatie te ontdekken
        </a>
      ) : (
        <>
          <div className="atlas-discovery-selects">
            <label>
              Spelmodus
              <select value={scope} onChange={(event) => {
                const next = event.target.value as DiscoveryGameScope;
                setScope(next);
                try { localStorage.setItem('sb-ph-game-mode', next); } catch { /* selection remains active for this view */ }
              }}>
                <option value="story_mode">Story Mode</option>
                <option value="gta_online" disabled>GTA Online · binnenkort</option>
              </select>
            </label>
            <label>
              Personage
              <select value={character} onChange={(event) => {
                const next = event.target.value as DiscoveryCharacter;
                setCharacter(next);
                try { localStorage.setItem('sb-ph-story-character', next); } catch { /* selection remains active for this view */ }
              }}>
                <option value="jason">Jason</option>
                <option value="lucia">Lucia</option>
                <option value="shared">Shared</option>
              </select>
            </label>
          </div>
          <button
            className={`atlas-discovery-button${discovered ? ' is-discovered' : ''}`}
            type="button"
            disabled={status !== 'ready' || discovered || busy}
            onClick={() => void markDiscovered()}
          >
            <Check size={16} />
            {status === 'loading' ? 'Voortgang laden…' : busy ? 'Opslaan…' : discovered ? 'Ontdekt' : 'Markeer als ontdekt'}
          </button>
        </>
      )}
      {status === 'error' && <p className="atlas-discovery-message" role="status">Accountverbinding niet beschikbaar. Vernieuw de pagina of log opnieuw in.</p>}
      {message && <p className="atlas-discovery-message" role="status">{message}</p>}
      <small className="atlas-discovery-footnote">XP wordt per SocialBoost-account één keer per locatie en spelmodus toegekend. Personages houden hun eigen ontdekkingsstatus.</small>
    </section>
  );
}
