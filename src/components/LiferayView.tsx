import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LiferayBindingStatus,
  LiferayConnectionTestResult,
  LiferayRatchetParams,
  LiferayRatchetState,
  SavedFieldNote,
  SavedSimulation,
  SimulationState,
  SyncStatus,
} from '../types/auggent';
import {
  renderLiferayRatchet,
  stepLiferayRatchet,
  triggerRatchetRelease,
} from '../engine/liferayRatchet';
import {
  fetchLiferayObjectDefinitions,
  serializeFieldNoteForLiferay,
  serializeSimulationForLiferay,
} from '../services/liferayService';

interface LiferayViewProps {
  ratchetRef: React.MutableRefObject<LiferayRatchetState>;
  ratchetParams: LiferayRatchetParams;
  onUpdateRatchetParams: (patch: Partial<LiferayRatchetParams>) => void;
  onResetRatchet: () => void;
  onSaveRatchetSimulation: (canvas: HTMLCanvasElement | null) => void;
  dishSimRef: React.MutableRefObject<SimulationState>;
  notes: SavedFieldNote[];
  simulations: SavedSimulation[];
  liferayStatus: LiferayBindingStatus | null;
  isSyncing: boolean;
  onRefreshStatus: () => void;
  onTestConnection: () => Promise<LiferayConnectionTestResult | null>;
  onSyncAll: () => Promise<void>;
  onPushNote: (note: SavedFieldNote) => Promise<void>;
  onPushSimulation: (sim: SavedSimulation) => Promise<void>;
  onDeleteRemoteEntry: (collection: 'field-notes' | 'simulations', erc: string) => Promise<void>;
  onRestoreSimulation: (sim: SavedSimulation) => void;
  initialSubTab?: 'ratchet' | 'bindings';
}

function renderSyncLabel(status: SyncStatus) {
  if (status === 'synced') {
    return <span className="font-mono text-xs text-[#34D399]">● Synced</span>;
  }
  if (status === 'modified') {
    return <span className="font-mono text-xs text-[#F59E0B]">▲ Modified</span>;
  }
  if (status === 'error') {
    return <span className="font-mono text-xs text-[#F87171]">✖ Sync Failed</span>;
  }
  return <span className="font-mono text-xs text-[#8B9BB4]">○ Local Only</span>;
}

export const LiferayView: React.FC<LiferayViewProps> = ({
  ratchetRef,
  ratchetParams,
  onUpdateRatchetParams,
  onResetRatchet,
  onSaveRatchetSimulation,
  dishSimRef,
  notes,
  simulations,
  liferayStatus,
  isSyncing,
  onRefreshStatus,
  onTestConnection,
  onSyncAll,
  onPushNote,
  onPushSimulation,
  onDeleteRemoteEntry,
  onRestoreSimulation,
  initialSubTab = 'ratchet',
}) => {
  const [subTab, setSubTab] = useState<'ratchet' | 'bindings'>(initialSubTab);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showPlate, setShowPlate] = useState(false);
  const [testResult, setTestResult] = useState<LiferayConnectionTestResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [objectDefs, setObjectDefs] = useState<Record<string, unknown> | null>(null);
  const [selectedSchemaTab, setSelectedSchemaTab] = useState<
    'payload' | 'fieldNoteSchema' | 'simulationSchema'
  >('payload');
  const [inspectedRecordKey, setInspectedRecordKey] = useState<string | null>(null);
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [, setTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const paramsRef = useRef(ratchetParams);
  paramsRef.current = ratchetParams;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (subTab !== 'bindings' || objectDefs) return;
    fetchLiferayObjectDefinitions()
      .then((defs) => setObjectDefs(defs))
      .catch(() => {
        // Ignore silently if offline
      });
  }, [subTab, objectDefs]);

  useEffect(() => {
    if (subTab !== 'ratchet') return;
    const wrapper = stageWrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const syncSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(380, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(wrapper);

    let rafId = 0;
    let lastTime = performance.now();
    let uiAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isPlayingRef.current) {
        stepLiferayRatchet(
          ratchetRef.current,
          dt,
          paramsRef.current,
          dishSimRef.current.latest.kuramotoR
        );
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        const rect = wrapper.getBoundingClientRect();
        renderLiferayRatchet(
          ctx,
          Math.max(320, Math.floor(rect.width)),
          Math.max(380, Math.floor(rect.height)),
          ratchetRef.current,
          paramsRef.current
        );
      }

      uiAccum += dt;
      if (uiAccum >= 0.16) {
        uiAccum = 0;
        setTick((t) => (t + 1) % 10000);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [subTab, ratchetRef, dishSimRef]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width * 0.5;
    const dy = e.clientY - rect.top - rect.height * 0.5;
    const clickAngle = Math.atan2(dy, dx);

    const state = ratchetRef.current;
    let nearestIndex = 0;
    let minDiff = Infinity;
    state.teeth.forEach((tooth, idx) => {
      const worldAngle = state.wheelAngle + tooth.angle;
      const diff = Math.abs(
        Math.atan2(Math.sin(clickAngle - worldAngle), Math.cos(clickAngle - worldAngle))
      );
      if (diff < minDiff) {
        minDiff = diff;
        nearestIndex = idx;
      }
    });

    triggerRatchetRelease(state, ratchetParams, nearestIndex);
    setTick((t) => (t + 1) % 10000);
  };

  const handleRunConnectionTest = async () => {
    setIsTesting(true);
    try {
      const res = await onTestConnection();
      setTestResult(res);
    } finally {
      setIsTesting(false);
    }
  };

  const state = ratchetRef.current;
  const history = state.history;

  // Build compact SVG path for R(t) irreversible staircase & Σq_i charge sawtooth
  const chartData = useMemo(() => {
    const w = 340;
    const h = 84;
    if (history.length < 2) {
      return { rPath: '', qPath: '', thetaY: h * 0.35, w, h };
    }
    const minR = history[0].radiusR;
    const maxR = Math.max(minR + 10, history[history.length - 1].radiusR);
    const maxQ = Math.max(ratchetParams.thresholdThetaP * 1.15, 2);

    const rPts = history.map((pt, idx) => {
      const x = (idx / (history.length - 1)) * w;
      const y = h - 8 - ((pt.radiusR - minR) / (maxR - minR)) * (h - 18);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const qPts = history.map((pt, idx) => {
      const x = (idx / (history.length - 1)) * w;
      const y = h - 8 - (Math.min(pt.totalCharge, maxQ) / maxQ) * (h - 18);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const thetaY = h - 8 - (ratchetParams.thresholdThetaP / maxQ) * (h - 18);
    return {
      rPath: `M ${rPts.join(' L ')}`,
      qPath: `M ${qPts.join(' L ')}`,
      thetaY,
      w,
      h,
    };
  }, [history, ratchetParams.thresholdThetaP]);

  // Unified records list for the DXP Headless Bindings table
  const unifiedRecords = useMemo(() => {
    const noteRows = notes.map((n) => ({
      key: `note:${n.id}`,
      collection: 'field-notes' as const,
      kindLabel: 'Field Note',
      title: n.title,
      erc: n.externalReferenceCode,
      liferayId: n.liferayId,
      syncStatus: n.syncStatus,
      syncError: n.syncError,
      lastSyncedAt: n.lastSyncedAt,
      createdAt: n.createdAt,
      payload: serializeFieldNoteForLiferay(n),
      rawNote: n,
      rawSim: null as SavedSimulation | null,
    }));
    const simRows = simulations.map((s) => ({
      key: `sim:${s.id}`,
      collection: 'simulations' as const,
      kindLabel: s.kind === 'liferay-ratchet' ? 'Ratchet Sim' : 'Dish Sim',
      title: s.title,
      erc: s.externalReferenceCode,
      liferayId: s.liferayId,
      syncStatus: s.syncStatus,
      syncError: s.syncError,
      lastSyncedAt: s.lastSyncedAt,
      createdAt: s.createdAt,
      payload: serializeSimulationForLiferay(s),
      rawNote: null as SavedFieldNote | null,
      rawSim: s,
    }));
    return [...simRows, ...noteRows];
  }, [notes, simulations]);

  const activeInspectedRecord =
    unifiedRecords.find((r) => r.key === inspectedRecordKey) ?? unifiedRecords[0] ?? null;

  const displayedJson = useMemo(() => {
    if (selectedSchemaTab === 'fieldNoteSchema') {
      return JSON.stringify(objectDefs?.auggentFieldNote ?? { loading: true }, null, 2);
    }
    if (selectedSchemaTab === 'simulationSchema') {
      return JSON.stringify(objectDefs?.auggentSimulation ?? { loading: true }, null, 2);
    }
    if (activeInspectedRecord) {
      return JSON.stringify(
        {
          externalReferenceCode: activeInspectedRecord.erc,
          endpoint:
            activeInspectedRecord.collection === 'field-notes'
              ? liferayStatus?.endpoints.fieldNotes ?? '/o/c/auggentfieldnotes'
              : liferayStatus?.endpoints.simulations ?? '/o/c/auggentsimulations',
          body: activeInspectedRecord.payload,
        },
        null,
        2
      );
    }
    return JSON.stringify(
      {
        message: 'Save a Dish Snapshot or Ratchet Simulation to inspect its Liferay DXP Object Entry payload.',
      },
      null,
      2
    );
  }, [selectedSchemaTab, objectDefs, activeInspectedRecord, liferayStatus]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(displayedJson);
      setCopiedSchema(true);
      window.setTimeout(() => setCopiedSchema(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadSchema = (key: 'auggentFieldNote' | 'auggentSimulation', filename: string) => {
    const schema = objectDefs?.[key];
    if (!schema) return;
    const blob = new Blob([JSON.stringify(schema, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const syncedCount = unifiedRecords.filter((r) => r.syncStatus === 'synced').length;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#07090E]">
      {/* Sub-Mode Strip */}
      <div className="px-6 py-2.5 border-b border-[#1A2232] bg-[#090D15] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-display text-sm text-[#F8FAFC]">Auggent ⋈ Liferay</span>
          <span className="text-[#475569]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-[#8B9BB4] tabular-nums">
            R = {state.radiusR.toFixed(1)} · {state.clicks} clicks
          </span>
          <span className="hidden sm:inline text-[#475569]" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline font-mono text-xs">
            {liferayStatus?.configured ? (
              <span className="text-[#34D399]">● DXP Bound ({syncedCount}/{unifiedRecords.length} synced)</span>
            ) : (
              <span className="text-[#F59E0B]">▲ DXP Env Unconfigured</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-[#07090E] p-0.5 rounded border border-[#1A2232]">
          <button
            type="button"
            onClick={() => setSubTab('ratchet')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              subTab === 'ratchet'
                ? 'bg-[#172133] text-[#F5B83D]'
                : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
            }`}
          >
            Asymmetrical Ratchet
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bindings')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              subTab === 'bindings'
                ? 'bg-[#172133] text-[#22D3EE]'
                : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
            }`}
          >
            DXP Headless Bindings
          </button>
        </div>
      </div>

      {subTab === 'ratchet' ? (
        <div className="flex flex-col lg:flex-row flex-1 min-h-0">
          {/* Left Ratchet Controls Column */}
          <aside className="w-full lg:w-[336px] shrink-0 bg-[#0B0F17] border-b lg:border-b-0 lg:border-r border-[#1A2232] flex flex-col justify-between">
            <div className="p-5 flex flex-col gap-5 overflow-y-auto">
              <div>
                <p className="font-display italic text-[15px] leading-relaxed text-[#CBD5E1]">
                  ...composition, not determinism. The Liferay does not return to a prior configuration; it only composes outward.
                </p>
              </div>

              {/* Dish-to-Liferay Live Coupling */}
              <div className="flex items-center justify-between pt-4 border-t border-[#1A2232]">
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-[#CBD5E1]">Couple with Dish R</span>
                  <span className="text-[11px] text-[#64748B] font-mono tabular-nums">
                    Dish coherence {dishSimRef.current.latest.kuramotoR.toFixed(2)} → P_eff{' '}
                    {state.effectivePresenceP.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ratchetParams.coupleWithDish}
                  onClick={() =>
                    onUpdateRatchetParams({ coupleWithDish: !ratchetParams.coupleWithDish })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    ratchetParams.coupleWithDish
                      ? 'bg-[#102922] border-[#34D399]/50 text-[#34D399]'
                      : 'bg-[#07090E] border-[#1E2738] text-[#8B9BB4] hover:text-[#E2E8F0]'
                  }`}
                >
                  {ratchetParams.coupleWithDish ? 'Coupled' : 'Manual'}
                </button>
              </div>

              {/* Governing Parameters */}
              <div className="flex flex-col gap-3.5 pt-4 border-t border-[#1A2232]">
                <span className="text-xs font-medium text-[#CBD5E1]">Ratchet Dynamics</span>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8B9BB4]">Conscious Presence (P)</span>
                    <span className="font-mono tabular-nums text-[#F5B83D]">
                      {ratchetParams.presenceP.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.4}
                    step={0.02}
                    value={ratchetParams.presenceP}
                    onChange={(e) =>
                      onUpdateRatchetParams({ presenceP: parseFloat(e.target.value) })
                    }
                    className="lab-slider"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8B9BB4]">Charge Coupling (κ)</span>
                    <span className="font-mono tabular-nums text-[#E2E8F0]">
                      {ratchetParams.couplingKappa.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    value={ratchetParams.couplingKappa}
                    onChange={(e) =>
                      onUpdateRatchetParams({ couplingKappa: parseFloat(e.target.value) })
                    }
                    className="lab-slider"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8B9BB4]">Symmetry-Break Noise (σ)</span>
                    <span className="font-mono tabular-nums text-[#22D3EE]">
                      {ratchetParams.noiseSigma.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.2}
                    step={0.02}
                    value={ratchetParams.noiseSigma}
                    onChange={(e) =>
                      onUpdateRatchetParams({ noiseSigma: parseFloat(e.target.value) })
                    }
                    className="lab-slider"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8B9BB4]">Outward Expansion Step (α)</span>
                    <span className="font-mono tabular-nums text-[#F5B83D]">
                      +{ratchetParams.expansionAlpha.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={0.5}
                    value={ratchetParams.expansionAlpha}
                    onChange={(e) =>
                      onUpdateRatchetParams({ expansionAlpha: parseFloat(e.target.value) })
                    }
                    className="lab-slider"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8B9BB4]">Release Threshold (θ_p)</span>
                    <span className="font-mono tabular-nums text-[#E2E8F0]">
                      {ratchetParams.thresholdThetaP.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2.5}
                    max={16}
                    step={0.5}
                    value={ratchetParams.thresholdThetaP}
                    onChange={(e) =>
                      onUpdateRatchetParams({ thresholdThetaP: parseFloat(e.target.value) })
                    }
                    className="lab-slider"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8B9BB4]">Ratchet Teeth (i = 1..N)</span>
                    <span className="font-mono tabular-nums text-[#E2E8F0]">
                      {ratchetParams.toothCount}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={24}
                    step={1}
                    value={ratchetParams.toothCount}
                    onChange={(e) =>
                      onUpdateRatchetParams({ toothCount: parseInt(e.target.value, 10) })
                    }
                    className="lab-slider"
                  />
                </label>
              </div>
            </div>

            {/* Playback & Save Bar */}
            <div className="p-4 border-t border-[#1A2232] bg-[#080B12] flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] transition-colors"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerRatchetRelease(ratchetRef.current, ratchetParams);
                    setTick((t) => (t + 1) % 10000);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded border border-[#F5B83D]/40 text-[#F5B83D] hover:bg-[#F5B83D]/10 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Release</span>
                </button>
                <button
                  type="button"
                  onClick={onResetRatchet}
                  aria-label="Reset ratchet"
                  title="Reset ratchet"
                  className="inline-flex items-center justify-center p-2 text-xs rounded border border-[#1E2738] text-[#8B9BB4] hover:border-[#2E3D57] hover:text-[#E2E8F0] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onSaveRatchetSimulation(canvasRef.current)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded bg-[#F5B83D] text-[#07090E] hover:bg-[#FBBF24] transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Simulation for Liferay Sync</span>
              </button>
            </div>
          </aside>

          {/* Center Ratchet Observatory + Equations */}
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-5 py-2.5 border-b border-[#1A2232] bg-[#0A0E17] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8B9BB4]">
              <div className="flex items-center gap-2">
                <span className="text-[#F8FAFC] font-medium">The Augmented Asymmetrical Ratchet</span>
                <span aria-hidden="true">·</span>
                <span>Click any sector to trigger a conscious release impulse</span>
              </div>
              <span className="font-mono tabular-nums text-[#F5B83D]">
                Θ = {state.heavisideActive ? '1 (Release)' : '0 (Accumulating)'}
              </span>
            </div>

            <div
              ref={stageWrapperRef}
              className="relative flex-1 min-h-[390px] w-full overflow-hidden"
            >
              <canvas
                ref={canvasRef}
                onClick={handleCanvasClick}
                className="block w-full h-full cursor-crosshair"
              />
            </div>

            {/* Bottom Telemetry & Governing Equations Panel */}
            <section className="border-t border-[#1A2232] bg-[#0B0F17] px-6 py-5 flex flex-col gap-5">
              {/* Metrics + Live R(t)/Σq(t) Sparkline */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
                <div className="xl:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#8B9BB4]">Liferay Radius R</span>
                    <div className="font-mono tabular-nums text-xl font-semibold text-[#F5B83D]">
                      {state.radiusR.toFixed(1)}
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      ΔR +{(state.radiusR - state.initialRadius).toFixed(1)} irreversible
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#8B9BB4]">Accumulated Σ qᵢ</span>
                    <div className="font-mono tabular-nums text-xl font-semibold text-[#22D3EE]">
                      {state.totalCharge.toFixed(2)}
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      Threshold θₚ {ratchetParams.thresholdThetaP.toFixed(1)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#8B9BB4]">Conscious Clicks</span>
                    <div className="font-mono tabular-nums text-xl font-semibold text-[#F8FAFC]">
                      {state.clicks}
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      {state.rays.length} emitted rays
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#8B9BB4]">Last Jitter σξ</span>
                    <div className="font-mono tabular-nums text-xl font-semibold text-[#34D399]">
                      {((state.lastReleaseJitterRad * 180) / Math.PI).toFixed(1)}°
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      P_eff {state.effectivePresenceP.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="xl:col-span-5 bg-[#07090E] border border-[#1A2232] rounded p-3">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#8B9BB4] mb-1.5">
                    <span>R(t) Outward Staircase &amp; Σqᵢ(t) Charge</span>
                    <span className="text-[#F5B83D]">θₚ = {ratchetParams.thresholdThetaP.toFixed(1)}</span>
                  </div>
                  <svg
                    viewBox={`0 0 ${chartData.w} ${chartData.h}`}
                    className="w-full h-[76px] overflow-visible"
                    aria-label="Liferay radius and charge trajectory"
                  >
                    <line
                      x1={0}
                      y1={chartData.thetaY}
                      x2={chartData.w}
                      y2={chartData.thetaY}
                      stroke="#F59E0B"
                      strokeOpacity={0.35}
                      strokeDasharray="3 3"
                    />
                    {chartData.qPath && (
                      <path
                        d={chartData.qPath}
                        fill="none"
                        stroke="#22D3EE"
                        strokeWidth={1.4}
                      />
                    )}
                    {chartData.rPath && (
                      <path
                        d={chartData.rPath}
                        fill="none"
                        stroke="#F5B83D"
                        strokeWidth={1.8}
                      />
                    )}
                  </svg>
                </div>
              </div>

              {/* Governing Equations & Conceptual Principles (from tauk.info/liferay plate) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 pt-4 border-t border-[#1A2232]">
                <div className="xl:col-span-7 flex flex-col gap-2.5 text-xs leading-relaxed text-[#94A3B8]">
                  <p>
                    <strong className="text-[#F8FAFC] font-medium">Conscious release:</strong> teeth do not click on a fixed cadence; they release when accumulated xenτₖ pressure crosses a presence-modulated threshold θₚ.
                  </p>
                  <p>
                    <strong className="text-[#F8FAFC] font-medium">Spontaneous symmetry break:</strong> the moment of release contains stochastic angular jitter σξᵢ(t), so the emitted ray is never quite where geometry predicts. Composition, not determinism.
                  </p>
                  <p>
                    <strong className="text-[#F8FAFC] font-medium">One-way expansion:</strong> each click increments the wheel&apos;s radius R irreversibly. The Liferay does not return to a prior configuration; it only composes outward (cf. Persistent τₖ Acceleration).
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowPlate((p) => !p)}
                      className="text-xs font-mono text-[#22D3EE] hover:underline"
                    >
                      {showPlate ? 'Hide Reference Monograph Plate' : 'Inspect Reference Monograph Plate (tauk.info/liferay)'}
                    </button>
                  </div>
                </div>

                <div className="xl:col-span-5 bg-[#0A101E] border border-[#1E2A42] rounded p-4 flex flex-col gap-2.5">
                  <div className="font-mono text-sm text-[#F5B83D] flex flex-wrap gap-x-6 gap-y-1">
                    <span>Ṙ = α Θ(Σᵢ qᵢ − θₚ)</span>
                    <span>q̇ᵢ = κP + σξᵢ(t)</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#8B9BB4] leading-relaxed">
                    where R = Liferay radius (never decreases), qᵢ = xenτₖ charge on tooth i, P = conscious presence coefficient, σξ = spontaneous symmetry-break noise, Θ = Heaviside step release function.
                  </div>
                </div>
              </div>

              {showPlate && (
                <div className="pt-4 border-t border-[#1A2232]">
                  <img
                    src="/assets/aistudio/image_571cde50.png"
                    alt="The Augmented Asymmetrical Ratchet reference plate from tauk.info/liferay"
                    className="w-full max-w-3xl rounded border border-[#1E2A42] block"
                  />
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* DXP HEADLESS SERVICE BINDINGS WORKSPACE */
        <div className="max-w-[1280px] mx-auto w-full px-6 py-8 flex flex-col gap-8">
          {/* Header & Primary Sync Controls */}
          <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#1A2232]">
            <div>
              <div className="text-xs font-mono text-[#8B9BB4]">
                Server-Side Proxy · Liferay DXP Headless Object APIs
              </div>
              <h1 className="font-display text-3xl font-medium text-[#F8FAFC] mt-1">
                Liferay DXP Headless Bindings
              </h1>
              <p className="text-sm text-[#94A3B8] mt-1.5 max-w-2xl">
                Synchronize saved Auggent field notes and simulation snapshots with Liferay DXP Custom Object Entries via idempotent External Reference Code (ERC) upserts.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onRefreshStatus}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#1E2738] text-[#CBD5E1] hover:border-[#2E3D57] hover:text-[#F8FAFC] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                disabled={isTesting}
                onClick={handleRunConnectionTest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] disabled:opacity-50 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{isTesting ? 'Testing…' : 'Test Connection'}</span>
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={onSyncAll}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded bg-[#22D3EE] text-[#07090E] hover:bg-[#38BDF8] disabled:opacity-50 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isSyncing ? 'Syncing…' : 'Sync All with Liferay'}</span>
              </button>
            </div>
          </div>

          {/* 3-Column Binding Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#0B0F17] border border-[#1A2232] rounded p-4 flex flex-col gap-1.5">
              <span className="text-xs text-[#8B9BB4]">Server Binding State</span>
              <div className="font-mono text-sm font-medium">
                {liferayStatus?.validationError ? (
                  <span className="text-[#F87171]">✖ Configuration Error</span>
                ) : liferayStatus?.configured ? (
                  <span className="text-[#34D399]">● Configured &amp; Ready</span>
                ) : (
                  <span className="text-[#F59E0B]">▲ Awaiting Server Env Vars</span>
                )}
              </div>
              <span className="text-xs font-mono text-[#64748B] truncate">
                {liferayStatus?.baseUrl || 'LIFERAY_BASE_URL not set'}
              </span>
            </div>

            <div className="bg-[#0B0F17] border border-[#1A2232] rounded p-4 flex flex-col gap-1.5">
              <span className="text-xs text-[#8B9BB4]">Authentication &amp; Objects</span>
              <div className="font-mono text-sm text-[#F8FAFC]">
                {(liferayStatus?.authMode ?? 'oauth2').toUpperCase()} ·{' '}
                {liferayStatus?.hasCredentials ? 'Credentials Loaded' : 'No Credentials'}
              </div>
              <span className="text-xs font-mono text-[#64748B] truncate">
                {liferayStatus?.endpoints.fieldNotes ?? '/o/c/auggentfieldnotes'} ·{' '}
                {liferayStatus?.endpoints.simulations ?? '/o/c/auggentsimulations'}
              </span>
            </div>

            <div className="bg-[#0B0F17] border border-[#1A2232] rounded p-4 flex flex-col gap-1.5">
              <span className="text-xs text-[#8B9BB4]">Archive Sync Coverage</span>
              <div className="font-mono tabular-nums text-sm text-[#F8FAFC]">
                {syncedCount} of {unifiedRecords.length} entries synced
              </div>
              <span className="text-xs font-mono tabular-nums text-[#64748B]">
                {notes.length} field notes · {simulations.length} simulations
              </span>
            </div>
          </div>

          {/* Connection Test or Missing Config Guidance */}
          {(liferayStatus?.validationError || !liferayStatus?.configured || testResult) && (
            <div className="bg-[#0B0F17] border border-[#1A2232] rounded p-5 flex flex-col gap-2 text-xs">
              {liferayStatus?.validationError && (
                <p className="text-[#F87171] font-mono">{liferayStatus.validationError}</p>
              )}
              {!liferayStatus?.configured && !liferayStatus?.validationError && (
                <div className="flex flex-col gap-2 text-[#94A3B8]">
                  <p className="text-[#E2E8F0] font-medium">
                    Server-side credentials keep Liferay tokens out of the browser.
                  </p>
                  <p>
                    Configure <code className="font-mono text-[#22D3EE]">LIFERAY_BASE_URL</code>,{' '}
                    <code className="font-mono text-[#22D3EE]">LIFERAY_AUTH_MODE</code> (
                    <code className="font-mono">oauth2</code>, <code className="font-mono">bearer</code>, or{' '}
                    <code className="font-mono">basic</code>), and the corresponding credentials in your server environment (see{' '}
                    <code className="font-mono text-[#CBD5E1]">.env.example</code>). Local field notes and simulations continue working offline until connected.
                  </p>
                </div>
              )}
              {testResult && (
                <div className="pt-2 border-t border-[#1A2232] flex flex-col gap-1.5 font-mono">
                  <div className={testResult.ok ? 'text-[#34D399]' : 'text-[#F87171]'}>
                    {testResult.ok
                      ? `● Connected to ${testResult.baseUrl} (${testResult.authMode})`
                      : `✖ Connection test failed: ${testResult.error || 'One or more object endpoints did not respond cleanly.'}`}
                  </div>
                  {testResult.fieldNotes && (
                    <div className="text-[#94A3B8]">
                      Field Notes ({testResult.fieldNotes.endpoint}):{' '}
                      {testResult.fieldNotes.ok
                        ? `HTTP ${testResult.fieldNotes.status} · ${testResult.fieldNotes.totalCount ?? 0} remote entries`
                        : `HTTP ${testResult.fieldNotes.status} · ${testResult.fieldNotes.error}`}
                    </div>
                  )}
                  {testResult.simulations && (
                    <div className="text-[#94A3B8]">
                      Simulations ({testResult.simulations.endpoint}):{' '}
                      {testResult.simulations.ok
                        ? `HTTP ${testResult.simulations.status} · ${testResult.simulations.totalCount ?? 0} remote entries`
                        : `HTTP ${testResult.simulations.status} · ${testResult.simulations.error}`}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Split Table + Live Headless Payload / Object Schema Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left 7 cols: Sync Queue Table */}
            <section className="xl:col-span-7 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg text-[#F8FAFC]">
                  Object Entry Sync Queue
                </h2>
                <span className="text-xs font-mono text-[#64748B]">
                  PUT /by-external-reference-code/{'{erc}'}
                </span>
              </div>

              {unifiedRecords.length === 0 ? (
                <div className="bg-[#0B0F17] border border-[#1A2232] rounded p-6 text-sm text-[#8B9BB4]">
                  No field notes or simulations saved yet. Record a Dish snapshot or save an Asymmetrical Ratchet simulation to queue Object Entries for Liferay DXP.
                </div>
              ) : (
                <div className="bg-[#0B0F17] border border-[#1A2232] rounded overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#1A2232] text-[#8B9BB4] font-mono">
                        <th className="py-2.5 px-3 font-medium">Entry</th>
                        <th className="py-2.5 px-3 font-medium">ERC / Liferay ID</th>
                        <th className="py-2.5 px-3 font-medium">Status</th>
                        <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unifiedRecords.map((row) => {
                        const selected = activeInspectedRecord?.key === row.key;
                        return (
                          <tr
                            key={row.key}
                            onClick={() => {
                              setInspectedRecordKey(row.key);
                              setSelectedSchemaTab('payload');
                            }}
                            className={`border-b border-[#1A2232]/70 cursor-pointer transition-colors ${
                              selected ? 'bg-[#121B2E]' : 'hover:bg-[#0F1524]'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="text-[#F8FAFC] font-medium truncate max-w-[200px]">
                                {row.title}
                              </div>
                              <div className="text-[11px] font-mono text-[#64748B]">
                                {row.kindLabel} · {row.createdAt}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px]">
                              <div className="text-[#CBD5E1] truncate max-w-[160px]">{row.erc}</div>
                              <div className="text-[#64748B]">
                                {row.liferayId ? `ID #${row.liferayId}` : 'Not assigned'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {renderSyncLabel(row.syncStatus)}
                              {row.syncError && (
                                <div
                                  className="text-[10px] text-[#F87171] truncate max-w-[140px] mt-0.5"
                                  title={row.syncError}
                                >
                                  {row.syncError}
                                </div>
                              )}
                            </td>
                            <td
                              className="py-2.5 px-3 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                {row.rawSim && (
                                  <button
                                    type="button"
                                    onClick={() => onRestoreSimulation(row.rawSim!)}
                                    className="px-2 py-1 text-[11px] rounded border border-[#1E2738] text-[#CBD5E1] hover:text-[#F8FAFC]"
                                  >
                                    Load
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (row.rawNote) void onPushNote(row.rawNote);
                                    if (row.rawSim) void onPushSimulation(row.rawSim);
                                  }}
                                  className="px-2 py-1 text-[11px] rounded bg-[#162033] text-[#22D3EE] hover:bg-[#1E2C45]"
                                >
                                  Push
                                </button>
                                {row.syncStatus === 'synced' && (
                                  <button
                                    type="button"
                                    aria-label={`Delete remote Liferay entry ${row.erc}`}
                                    title="Delete from Liferay DXP"
                                    onClick={() => void onDeleteRemoteEntry(row.collection, row.erc)}
                                    className="p-1 text-[#64748B] hover:text-[#F87171]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Right 5 cols: Payload & Object Definition Schema Inspector */}
            <section className="xl:col-span-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-[#0B0F17] p-0.5 rounded border border-[#1A2232]">
                  {(
                    [
                      { id: 'payload', label: 'Entry Payload' },
                      { id: 'fieldNoteSchema', label: 'Note Schema' },
                      { id: 'simulationSchema', label: 'Sim Schema' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSelectedSchemaTab(tab.id)}
                      className={`px-2.5 py-1 text-xs rounded transition-colors ${
                        selectedSchemaTab === tab.id
                          ? 'bg-[#172133] text-[#F8FAFC]'
                          : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-[#1E2738] text-[#CBD5E1] hover:text-[#F8FAFC]"
                  >
                    {copiedSchema ? <Check className="w-3 h-3 text-[#34D399]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedSchema ? 'Copied' : 'Copy'}</span>
                  </button>
                  {selectedSchemaTab !== 'payload' && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadSchema(
                          selectedSchemaTab === 'fieldNoteSchema'
                            ? 'auggentFieldNote'
                            : 'auggentSimulation',
                          selectedSchemaTab === 'fieldNoteSchema'
                            ? 'Liferay_Object_AuggentFieldNote.json'
                            : 'Liferay_Object_AuggentSimulation.json'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45]"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export JSON</span>
                    </button>
                  )}
                </div>
              </div>

              <pre className="bg-[#080B13] border border-[#1A2232] rounded p-4 text-[11px] font-mono text-[#CBD5E1] overflow-auto max-h-[430px] leading-relaxed">
                {displayedJson}
              </pre>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
