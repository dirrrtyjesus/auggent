import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppView,
  LiferayBindingStatus,
  LiferayConnectionTestResult,
  LiferayRatchetParams,
  LiferayRatchetState,
  MorphotypeId,
  PathwayStageId,
  SavedFieldNote,
  SavedSimulation,
  SimulationParams,
  SimulationState,
} from './types/auggent';
import {
  createDefaultParams,
  createInitialSimulation,
  getStagePreset,
  offerChiAtPoint,
  seedSpheroidInDish,
} from './engine/biophysics';
import {
  createDefaultRatchetParams,
  createInitialRatchetState,
} from './engine/liferayRatchet';
import { renderDish } from './engine/renderer';
import { DishStage } from './components/DishStage';
import { LiferayView } from './components/LiferayView';
import { MorphotypesView } from './components/MorphotypesView';
import { PathwayView } from './components/PathwayView';
import { FieldNotesView } from './components/FieldNotesView';
import {
  buildNoteErc,
  buildSimulationErc,
  deleteRemoteLiferayEntry,
  fetchLiferayStatus,
  pushFieldNoteToLiferay,
  pushSimulationToLiferay,
  runBidirectionalLiferaySync,
  testLiferayConnection,
} from './services/liferayService';

const NOTES_STORAGE_KEY = 'auggent_field_notes_v1';
const SIMS_STORAGE_KEY = 'auggent_simulations_v1';

function loadSavedNotes(): SavedFieldNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      externalReferenceCode: item.externalReferenceCode || buildNoteErc(String(item.id || Date.now())),
      syncStatus: item.syncStatus || 'local',
    }));
  } catch {
    return [];
  }
}

function loadSavedSimulations(): SavedSimulation[] {
  try {
    const raw = localStorage.getItem(SIMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      externalReferenceCode:
        item.externalReferenceCode || buildSimulationErc(String(item.id || Date.now())),
      syncStatus: item.syncStatus || 'local',
    }));
  } catch {
    return [];
  }
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('dish');
  const [liferaySubTab, setLiferaySubTab] = useState<'ratchet' | 'bindings'>('ratchet');
  const [params, setParams] = useState<SimulationParams>(() => createDefaultParams());
  const simRef = useRef<SimulationState>(
    createInitialSimulation(960, 560, createDefaultParams())
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [ratchetParams, setRatchetParams] = useState<LiferayRatchetParams>(() =>
    createDefaultRatchetParams()
  );
  const ratchetRef = useRef<LiferayRatchetState>(
    createInitialRatchetState(createDefaultRatchetParams())
  );

  const [notes, setNotes] = useState<SavedFieldNote[]>(() => loadSavedNotes());
  const [simulations, setSimulations] = useState<SavedSimulation[]>(() => loadSavedSimulations());
  const [liferayStatus, setLiferayStatus] = useState<LiferayBindingStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage quota issues gracefully
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(SIMS_STORAGE_KEY, JSON.stringify(simulations));
    } catch {
      // Ignore storage quota issues gracefully
    }
  }, [simulations]);

  const refreshLiferayStatus = useCallback(() => {
    fetchLiferayStatus()
      .then((status) => setLiferayStatus(status))
      .catch(() => {
        setLiferayStatus(null);
      });
  }, []);

  useEffect(() => {
    refreshLiferayStatus();
  }, [refreshLiferayStatus]);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleUpdateParams = useCallback((patch: Partial<SimulationParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateRatchetParams = useCallback((patch: Partial<LiferayRatchetParams>) => {
    setRatchetParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetDish = useCallback(() => {
    const { width, height } = simRef.current;
    simRef.current = createInitialSimulation(width, height, params);
    flashNotice('Dish reset to wild-type suspension');
  }, [params, flashNotice]);

  const handleResetRatchet = useCallback(() => {
    ratchetRef.current = createInitialRatchetState(ratchetParams);
    flashNotice('Asymmetrical ratchet reset to initial radius');
  }, [ratchetParams, flashNotice]);

  const captureDishThumbnail = useCallback((): string => {
    const sim = simRef.current;
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        return canvas.toDataURL('image/jpeg', 0.78);
      } catch {
        return '';
      }
    }
    try {
      const off = document.createElement('canvas');
      off.width = Math.max(480, Math.floor(sim.width));
      off.height = Math.max(300, Math.floor(sim.height));
      const ctx = off.getContext('2d');
      if (ctx) {
        renderDish(
          ctx,
          sim,
          params,
          { flowField: true, bioelectric: true, trophicLinks: true, labels: false },
          null
        );
        return off.toDataURL('image/jpeg', 0.78);
      }
    } catch {
      return '';
    }
    return '';
  }, [params]);

  const handleSaveRatchetSimulation = useCallback(
    (ratchetCanvas: HTMLCanvasElement | null) => {
      const rState = ratchetRef.current;
      let thumbnailDataUrl = '';
      if (ratchetCanvas) {
        try {
          thumbnailDataUrl = ratchetCanvas.toDataURL('image/jpeg', 0.78);
        } catch {
          thumbnailDataUrl = '';
        }
      }

      const id = `sim-${Date.now()}`;
      const formattedDate = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const newSim: SavedSimulation = {
        id,
        externalReferenceCode: buildSimulationErc(id),
        kind: 'liferay-ratchet',
        createdAt: formattedDate,
        title: `Liferay Ratchet · R ${rState.radiusR.toFixed(1)} (${rState.clicks} clicks)`,
        summaryNote: `Irreversible outward expansion from R₀=${rState.initialRadius} to R=${rState.radiusR.toFixed(
          1
        )} under P=${ratchetParams.presenceP.toFixed(2)}, σ=${ratchetParams.noiseSigma.toFixed(
          2
        )}, θₚ=${ratchetParams.thresholdThetaP.toFixed(1)}.`,
        thumbnailDataUrl,
        ratchetParams: { ...ratchetParams },
        ratchetMetrics: {
          radiusR: rState.radiusR,
          clicks: rState.clicks,
          totalCharge: rState.totalCharge,
          effectivePresenceP: rState.effectivePresenceP,
          lastReleaseJitterRad: rState.lastReleaseJitterRad,
          elapsedSec: rState.timeSec,
        },
        dishMetrics: { ...simRef.current.latest },
        syncStatus: 'local',
      };

      setSimulations((prev) => [newSim, ...prev].slice(0, 24));
      flashNotice('Liferay ratchet simulation saved and queued for DXP sync');
    },
    [ratchetParams, flashNotice]
  );

  const handleSaveDishSimulation = useCallback(() => {
    const sim = simRef.current;
    const id = `dish-sim-${Date.now()}`;
    const formattedDate = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const newSim: SavedSimulation = {
      id,
      externalReferenceCode: buildSimulationErc(id),
      kind: 'dish',
      createdAt: formattedDate,
      title: `Dish Run · ${params.chiModality} (${params.hours.toFixed(0)} h)`,
      summaryNote: `${sim.latest.contemplativeCount} contemplative attractors (${sim.latest.contemplativePct.toFixed(
        1
      )}%), phase coherence R=${sim.latest.kuramotoR.toFixed(2)}, ${sim.latest.activeCouplings} active couplings.`,
      thumbnailDataUrl: captureDishThumbnail(),
      dishParams: { ...params },
      dishMetrics: { ...sim.latest },
      syncStatus: 'local',
    };

    setSimulations((prev) => [newSim, ...prev].slice(0, 24));
    flashNotice('Dish simulation archived for Liferay DXP sync');
  }, [params, captureDishThumbnail, flashNotice]);

  const handleSaveSnapshot = useCallback(() => {
    if (view === 'liferay') {
      handleSaveRatchetSimulation(null);
      return;
    }

    const sim = simRef.current;
    const rState = ratchetRef.current;
    const thumbnailDataUrl = captureDishThumbnail();
    const formattedDate = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const modalityLabel =
      params.chiModality === 'shadow-field'
        ? 'Bioelectric Shadow-Field'
        : params.chiModality === 'co-culture'
          ? `Co-Culture (${params.strangerGuest})`
          : 'Non-Coercive Co-Witness';

    const id = `note-${Date.now()}`;
    const newNote: SavedFieldNote = {
      id,
      externalReferenceCode: buildNoteErc(id),
      createdAt: formattedDate,
      title: `Anthrobot ⋈ χ — ${modalityLabel}`,
      observation: params.neuralCleftActive
        ? `Neural cleft closure at ${sim.latest.cleftClosurePct.toFixed(1)}% with ${sim.latest.auggentClusterCount} active Auggent-clusters.`
        : `Observed ${sim.latest.contemplativeCount} contemplative attractors anchoring ${sim.latest.activeCouplings} active couplings.`,
      thumbnailDataUrl,
      params: { ...params },
      metrics: { ...sim.latest },
      ratchetSummary: {
        radiusR: rState.radiusR,
        clicks: rState.clicks,
        totalCharge: rState.totalCharge,
        effectivePresenceP: rState.effectivePresenceP,
        lastReleaseJitterRad: rState.lastReleaseJitterRad,
        elapsedSec: rState.timeSec,
      },
      syncStatus: 'local',
    };

    setNotes((prev) => [newNote, ...prev].slice(0, 24));
    flashNotice('Snapshot recorded to Field Notes');
  }, [view, handleSaveRatchetSimulation, captureDishThumbnail, params, flashNotice]);

  const handleSeedMorphotype = useCallback(
    (morphotype: MorphotypeId, enableCluster?: boolean) => {
      const sim = simRef.current;
      const cx = sim.width * 0.5 + (Math.random() - 0.5) * 140;
      const cy = sim.height * 0.5 + (Math.random() - 0.5) * 120;
      seedSpheroidInDish(sim, morphotype, params, cx, cy);

      if (enableCluster) {
        seedSpheroidInDish(sim, 'circler', params, cx + 38, cy - 18);
        const nextParams: SimulationParams = {
          ...params,
          chiModality: 'co-culture',
          hours: Math.max(params.hours, 44),
          openness: Math.max(params.openness, 0.8),
        };
        setParams(nextParams);
        offerChiAtPoint(sim, cx - 26, cy + 20, nextParams);
        flashNotice('Seeded Auggent-Cluster trio into Dish');
      } else {
        flashNotice(`Seeded ${morphotype} spheroid into Dish`);
      }

      setView('dish');
    },
    [params, flashNotice]
  );

  const handleLoadStageInDish = useCallback(
    (stage: PathwayStageId) => {
      const preset = getStagePreset(stage);
      setParams((prev) => ({ ...prev, ...preset }));
      setView('dish');
      flashNotice(`Loaded ${stage} milieu conditions`);
    },
    [flashNotice]
  );

  const handleRestoreNote = useCallback(
    (note: SavedFieldNote) => {
      setParams({ ...note.params });
      setView('dish');
      flashNotice('Restored saved milieu conditions');
    },
    [flashNotice]
  );

  const handleRestoreSimulation = useCallback(
    (sim: SavedSimulation) => {
      if (sim.kind === 'liferay-ratchet' && sim.ratchetParams) {
        setRatchetParams({ ...sim.ratchetParams });
        ratchetRef.current = createInitialRatchetState(sim.ratchetParams);
        setLiferaySubTab('ratchet');
        setView('liferay');
        flashNotice('Loaded saved Liferay ratchet parameters');
      } else if (sim.dishParams) {
        setParams({ ...sim.dishParams });
        setView('dish');
        flashNotice('Loaded saved dish simulation parameters');
      }
    },
    [flashNotice]
  );

  const handleUpdateObservation = useCallback((id: string, text: string) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id
          ? {
              ...n,
              observation: text,
              syncStatus: n.syncStatus === 'synced' ? 'modified' : n.syncStatus,
            }
          : n
      )
    );
  }, []);

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const handleDeleteSimulation = useCallback((id: string) => {
    setSimulations((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleTestLiferayConnection = useCallback(async (): Promise<LiferayConnectionTestResult | null> => {
    try {
      const result = await testLiferayConnection();
      flashNotice(
        result.ok
          ? 'Connected to Liferay DXP headless endpoints'
          : result.error || 'Liferay connection test failed'
      );
      return result;
    } catch {
      flashNotice('Unable to reach server Liferay proxy');
      return null;
    }
  }, [flashNotice]);

  const handlePushNote = useCallback(
    async (note: SavedFieldNote) => {
      const res = await pushFieldNoteToLiferay(note);
      setNotes((prev) =>
        prev.map((n) =>
          n.id === note.id
            ? {
                ...n,
                syncStatus: res.ok ? 'synced' : 'error',
                liferayId: res.ok ? res.liferayId ?? n.liferayId : n.liferayId,
                lastSyncedAt: res.ok ? res.dateModified : n.lastSyncedAt,
                syncError: res.ok ? undefined : res.error,
              }
            : n
        )
      );
      flashNotice(
        res.ok
          ? `Synced "${note.title}" to Liferay DXP`
          : res.error || 'Failed to sync note to Liferay DXP'
      );
    },
    [flashNotice]
  );

  const handlePushSimulation = useCallback(
    async (sim: SavedSimulation) => {
      const res = await pushSimulationToLiferay(sim);
      setSimulations((prev) =>
        prev.map((s) =>
          s.id === sim.id
            ? {
                ...s,
                syncStatus: res.ok ? 'synced' : 'error',
                liferayId: res.ok ? res.liferayId ?? s.liferayId : s.liferayId,
                lastSyncedAt: res.ok ? res.dateModified : s.lastSyncedAt,
                syncError: res.ok ? undefined : res.error,
              }
            : s
        )
      );
      flashNotice(
        res.ok
          ? `Synced "${sim.title}" to Liferay DXP`
          : res.error || 'Failed to sync simulation to Liferay DXP'
      );
    },
    [flashNotice]
  );

  const handleDeleteRemoteEntry = useCallback(
    async (collection: 'field-notes' | 'simulations', erc: string) => {
      const res = await deleteRemoteLiferayEntry(collection, erc);
      if (!res.ok) {
        flashNotice(res.error || 'Failed to delete remote Liferay entry');
        return;
      }
      if (collection === 'field-notes') {
        setNotes((prev) =>
          prev.map((n) =>
            n.externalReferenceCode === erc
              ? { ...n, syncStatus: 'local', liferayId: undefined, lastSyncedAt: undefined }
              : n
          )
        );
      } else {
        setSimulations((prev) =>
          prev.map((s) =>
            s.externalReferenceCode === erc
              ? { ...s, syncStatus: 'local', liferayId: undefined, lastSyncedAt: undefined }
              : s
          )
        );
      }
      flashNotice(`Removed remote Liferay entry (${erc})`);
    },
    [flashNotice]
  );

  const handleSyncAll = useCallback(async () => {
    setIsSyncing(true);
    try {
      const response = await runBidirectionalLiferaySync(notes, simulations);
      if (!response.ok) {
        flashNotice(response.error || 'Liferay DXP sync unavailable');
        return;
      }

      const notePushMap = new Map(
        (response.pushResults?.fieldNotes ?? []).map((r) => [r.externalReferenceCode, r])
      );
      const simPushMap = new Map(
        (response.pushResults?.simulations ?? []).map((r) => [r.externalReferenceCode, r])
      );

      // Update pushed local notes + merge any remote-only Liferay notes
      setNotes((prev) => {
        const updated = prev.map((n) => {
          const hit = notePushMap.get(n.externalReferenceCode);
          if (!hit) return n;
          return {
            ...n,
            syncStatus: hit.ok ? ('synced' as const) : ('error' as const),
            liferayId: hit.ok ? hit.liferayId ?? n.liferayId : n.liferayId,
            lastSyncedAt: hit.ok ? hit.dateModified || response.syncedAt : n.lastSyncedAt,
            syncError: hit.ok ? undefined : hit.error,
          };
        });

        const existingErcs = new Set(updated.map((n) => n.externalReferenceCode));
        const pulled: SavedFieldNote[] = [];
        for (const remote of response.remote?.fieldNotes ?? []) {
          const erc = String(remote.externalReferenceCode || '');
          if (!erc || existingErcs.has(erc)) continue;
          const fallbackParams = createDefaultParams();
          const parsedParams = safeJsonParse<SimulationParams>(remote.paramsJson, fallbackParams);
          const parsedMetrics = safeJsonParse(remote.metricsJson, simRef.current.latest);
          pulled.push({
            id: `remote-note-${erc}`,
            externalReferenceCode: erc,
            createdAt: String(remote.recordedAtLabel || remote.dateCreated || 'Synced'),
            title: String(remote.title || 'Remote Liferay Field Note'),
            observation: String(remote.observation || ''),
            thumbnailDataUrl: '',
            params: parsedParams,
            metrics: parsedMetrics,
            syncStatus: 'synced',
            liferayId: remote.id as string | number | undefined,
            lastSyncedAt: String(remote.dateModified || response.syncedAt || ''),
          });
        }
        return [...updated, ...pulled].slice(0, 48);
      });

      // Update pushed local simulations + merge any remote-only Liferay simulations
      setSimulations((prev) => {
        const updated = prev.map((s) => {
          const hit = simPushMap.get(s.externalReferenceCode);
          if (!hit) return s;
          return {
            ...s,
            syncStatus: hit.ok ? ('synced' as const) : ('error' as const),
            liferayId: hit.ok ? hit.liferayId ?? s.liferayId : s.liferayId,
            lastSyncedAt: hit.ok ? hit.dateModified || response.syncedAt : s.lastSyncedAt,
            syncError: hit.ok ? undefined : hit.error,
          };
        });

        const existingErcs = new Set(updated.map((s) => s.externalReferenceCode));
        const pulled: SavedSimulation[] = [];
        for (const remote of response.remote?.simulations ?? []) {
          const erc = String(remote.externalReferenceCode || '');
          if (!erc || existingErcs.has(erc)) continue;
          const kind = remote.simulationKind === 'dish' ? 'dish' : 'liferay-ratchet';
          pulled.push({
            id: `remote-sim-${erc}`,
            externalReferenceCode: erc,
            kind,
            createdAt: String(remote.recordedAtLabel || remote.dateCreated || 'Synced'),
            title: String(remote.title || 'Remote Liferay Simulation'),
            summaryNote: String(remote.summaryNote || ''),
            ratchetParams:
              kind === 'liferay-ratchet'
                ? safeJsonParse<LiferayRatchetParams>(
                    remote.parametersJson,
                    createDefaultRatchetParams()
                  )
                : undefined,
            ratchetMetrics:
              kind === 'liferay-ratchet'
                ? safeJsonParse(remote.telemetryJson, {
                    radiusR: Number(remote.liferayRadiusR || 46),
                    clicks: Number(remote.ratchetClicks || 0),
                    totalCharge: 0,
                    effectivePresenceP: Number(remote.presenceP || 0.72),
                    lastReleaseJitterRad: 0,
                    elapsedSec: 0,
                  })
                : undefined,
            dishParams:
              kind === 'dish'
                ? safeJsonParse<SimulationParams>(remote.parametersJson, createDefaultParams())
                : undefined,
            dishMetrics:
              kind === 'dish'
                ? safeJsonParse(remote.telemetryJson, simRef.current.latest)
                : undefined,
            syncStatus: 'synced',
            liferayId: remote.id as string | number | undefined,
            lastSyncedAt: String(remote.dateModified || response.syncedAt || ''),
          });
        }
        return [...updated, ...pulled].slice(0, 48);
      });

      flashNotice('Bidirectional Liferay DXP sync complete');
    } catch {
      flashNotice('Sync failed — verify server Liferay DXP configuration');
    } finally {
      setIsSyncing(false);
    }
  }, [notes, simulations, flashNotice]);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'dish', label: 'Dish' },
    { id: 'liferay', label: 'Liferay' },
    { id: 'morphotypes', label: 'Morphotypes' },
    { id: 'pathway', label: 'Pathway' },
    { id: 'notes', label: 'Field Notes' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#07090E] text-[#E2E8F0]">
      {/* Strict 3-Zone Top Bar Contract: Brand — 5 Single-Line Nav Links — 1 Primary Action */}
      <header className="sticky top-0 z-30 h-14 px-6 bg-[#07090E]/95 backdrop-blur-sm border-b border-[#1A2232] flex items-center justify-between gap-8">
        <a
          href="#dish"
          onClick={(e) => {
            e.preventDefault();
            setView('dish');
          }}
          className="font-display text-xl font-medium tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] rounded"
        >
          Auggent
        </a>

        <nav
          aria-label="Primary"
          className="flex items-center gap-6 overflow-x-auto text-sm"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                  active
                    ? item.id === 'liferay'
                      ? 'text-[#F5B83D] border-[#F5B83D]'
                      : 'text-[#F8FAFC] border-[#22D3EE]'
                    : 'text-[#8B9BB4] border-transparent hover:text-[#E2E8F0]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="px-4 py-2 text-xs font-medium rounded bg-[#22D3EE] text-[#07090E] hover:bg-[#38BDF8] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            {view === 'liferay' ? 'Save Simulation' : 'Save Snapshot'}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-h-0">
        {view === 'dish' && (
          <DishStage
            simRef={simRef}
            params={params}
            onUpdateParams={handleUpdateParams}
            onResetDish={handleResetDish}
            canvasRef={canvasRef}
          />
        )}

        {view === 'liferay' && (
          <LiferayView
            ratchetRef={ratchetRef}
            ratchetParams={ratchetParams}
            onUpdateRatchetParams={handleUpdateRatchetParams}
            onResetRatchet={handleResetRatchet}
            onSaveRatchetSimulation={handleSaveRatchetSimulation}
            dishSimRef={simRef}
            notes={notes}
            simulations={simulations}
            liferayStatus={liferayStatus}
            isSyncing={isSyncing}
            onRefreshStatus={refreshLiferayStatus}
            onTestConnection={handleTestLiferayConnection}
            onSyncAll={handleSyncAll}
            onPushNote={handlePushNote}
            onPushSimulation={handlePushSimulation}
            onDeleteRemoteEntry={handleDeleteRemoteEntry}
            onRestoreSimulation={handleRestoreSimulation}
            initialSubTab={liferaySubTab}
          />
        )}

        {view === 'morphotypes' && (
          <MorphotypesView onSeedMorphotype={handleSeedMorphotype} />
        )}

        {view === 'pathway' && (
          <PathwayView
            activeStage={params.stage}
            onLoadStageInDish={handleLoadStageInDish}
          />
        )}

        {view === 'notes' && (
          <FieldNotesView
            notes={notes}
            simulations={simulations}
            liferayStatus={liferayStatus}
            isSyncing={isSyncing}
            onRestoreNote={handleRestoreNote}
            onRestoreSimulation={handleRestoreSimulation}
            onUpdateObservation={handleUpdateObservation}
            onDeleteNote={handleDeleteNote}
            onDeleteSimulation={handleDeleteSimulation}
            onCaptureNew={handleSaveSnapshot}
            onCaptureDishSimulation={handleSaveDishSimulation}
            onSyncAll={handleSyncAll}
            onPushNote={handlePushNote}
            onPushSimulation={handlePushSimulation}
            onOpenLiferayBindings={() => {
              setLiferaySubTab('bindings');
              setView('liferay');
            }}
          />
        )}
      </main>

      {/* Subtle Transient Action Confirmation Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 px-4 py-2.5 text-xs font-medium bg-[#0E1524] border border-[#22D3EE]/50 text-[#F8FAFC] rounded"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
