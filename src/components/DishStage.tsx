import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import {
  ChiModality,
  LayerVisibility,
  PathwayStageId,
  SimulationParams,
  SimulationState,
  Spheroid,
  StrangerGuestType,
} from '../types/auggent';
import {
  UM_PER_PX,
  computeLocalVmem,
  getStagePreset,
  offerChiAtPoint,
  resizeSimulation,
  seedSpheroidInDish,
  stepSimulation,
} from '../engine/biophysics';
import { renderDish } from '../engine/renderer';
import { TelemetryCharts } from './TelemetryCharts';

interface DishStageProps {
  simRef: React.MutableRefObject<SimulationState>;
  params: SimulationParams;
  onUpdateParams: (patch: Partial<SimulationParams>) => void;
  onResetDish: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

const CHI_DESCRIPTIONS: Record<ChiModality, string> = {
  'shadow-field':
    'Click anywhere in the dish to release a gentle bioelectric Vmem contour—an unscripted landscape without forced trajectories.',
  'co-culture':
    'Click to introduce a stranger cluster during the 48 h eversion window, inviting mutual folding and co-eversion.',
  'co-witness':
    'Click to emit a listening harmonic ripple. The dish gently mirrors subtle phase shifts back as soft microenvironmental waves.',
};

const MORPHOTYPE_NAMES: Record<Spheroid['morphotype'], string> = {
  contemplative: 'Contemplative Attractor',
  circler: 'Orbital Circler',
  cruiser: 'Linear Cruiser',
};

export const DishStage: React.FC<DishStageProps> = ({
  simRef,
  params,
  onUpdateParams,
  onResetDish,
  canvasRef,
}) => {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const [isPlaying, setIsPlaying] = useState(true);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const [layers, setLayers] = useState<LayerVisibility>({
    flowField: true,
    bioelectric: true,
    trophicLinks: true,
    labels: false,
  });
  const layersRef = useRef(layers);
  layersRef.current = layers;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;

  const [cursorProbe, setCursorProbe] = useState<{
    xUm: number;
    yUm: number;
    vmem: number;
  } | null>(null);

  // Periodic UI state mirror for telemetry readouts (~6 Hz to keep React ultra-light while Canvas runs at 60fps)
  const [, setUiTick] = useState(0);

  useEffect(() => {
    const wrapper = stageWrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const syncSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(360, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      resizeSimulation(simRef.current, w, h);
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
        stepSimulation(simRef.current, dt, paramsRef.current);
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderDish(ctx, simRef.current, paramsRef.current, layersRef.current, selectedIdRef.current);
      }

      uiAccum += dt;
      if (uiAccum >= 0.18) {
        uiAccum = 0;
        setUiTick((t) => (t + 1) % 10000);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [canvasRef, simRef]);

  const handleStageClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Shift+Click seeds a new wild-type spheroid directly at cursor
    if (e.shiftKey) {
      const roll = Math.random();
      const morph = roll < 0.506 ? 'contemplative' : roll < 0.786 ? 'circler' : 'cruiser';
      const created = seedSpheroidInDish(simRef.current, morph, params, x, y);
      setSelectedId(created.id);
      return;
    }

    // Check if user clicked an existing spheroid to inspect it
    const hit = simRef.current.spheroids.find((s) => {
      const dx = s.x - x;
      const dy = s.y - y;
      return dx * dx + dy * dy <= (s.radius + 8) ** 2;
    });

    if (hit) {
      setSelectedId((prev) => (prev === hit.id ? null : hit.id));
      return;
    }

    // Otherwise, offer χ gently at the clicked coordinate
    offerChiAtPoint(simRef.current, x, y, params);
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setCursorProbe({
      xUm: x * UM_PER_PX,
      yUm: y * UM_PER_PX,
      vmem: computeLocalVmem(simRef.current, x, y),
    });
  };

  const handleStagePreset = (stage: PathwayStageId) => {
    onUpdateParams(getStagePreset(stage));
  };

  const handleAddWildType = () => {
    const roll = Math.random();
    const morph = roll < 0.506 ? 'contemplative' : roll < 0.786 ? 'circler' : 'cruiser';
    const created = seedSpheroidInDish(simRef.current, morph, params);
    setSelectedId(created.id);
  };

  const toggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const sim = simRef.current;
  const latest = sim.latest;
  const inspected = selectedId
    ? sim.spheroids.find((s) => s.id === selectedId) ?? null
    : null;

  return (
    <div className="flex flex-col lg:flex-row flex-1 min-h-0">
      {/* Left Parameter & Coupling Column */}
      <aside className="w-full lg:w-[336px] shrink-0 bg-[#0B0F17] border-b lg:border-b-0 lg:border-r border-[#1A2232] flex flex-col justify-between">
        <div className="p-5 flex flex-col gap-6 overflow-y-auto">
          {/* Quiet philosophical framing */}
          <div>
            <p className="font-display italic text-[15px] leading-relaxed text-[#CBD5E1]">
              ...leave the boundary open; offer χ as a threshold of hospitality rather than command.
            </p>
          </div>

          {/* 1. Developmental Stage Selector */}
          <div className="flex flex-col gap-2.5 pt-4 border-t border-[#1A2232]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#CBD5E1]">Developmental Stage</span>
              <span className="text-xs font-mono tabular-nums text-[#8B9BB4]">
                t = {params.hours.toFixed(0)} h
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#07090E] border border-[#1A2232] rounded-md">
              {(
                [
                  { id: 'release', label: 'Release' },
                  { id: 'eversion', label: 'Eversion' },
                  { id: 'reciprocity', label: 'Reciprocity' },
                ] as Array<{ id: PathwayStageId; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleStagePreset(item.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                    params.stage === item.id
                      ? 'bg-[#172133] text-[#F8FAFC]'
                      : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <label className="flex flex-col gap-1 mt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B9BB4]">Eversion Window</span>
                <span className="font-mono tabular-nums text-[#E2E8F0]">
                  {params.hours.toFixed(1)} <span className="text-[#64748B]">h</span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={72}
                step={0.5}
                value={params.hours}
                onChange={(e) => {
                  const h = parseFloat(e.target.value);
                  const stage: PathwayStageId =
                    h < 14 ? 'release' : h < 50 ? 'eversion' : 'reciprocity';
                  onUpdateParams({ hours: h, stage });
                }}
                className="lab-slider"
              />
            </label>
          </div>

          {/* 2. χ Coupling Modality */}
          <div className="flex flex-col gap-2.5 pt-4 border-t border-[#1A2232]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#CBD5E1]">
                Xenial Coupling (<span className="font-display italic">χ</span>)
              </span>
              <span className="text-xs font-mono text-[#8B9BB4]">Anthrobot ⋈ χ</span>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 bg-[#07090E] border border-[#1A2232] rounded-md">
              {(
                [
                  { id: 'shadow-field', label: 'Shadow-Field' },
                  { id: 'co-culture', label: 'Co-Culture' },
                  { id: 'co-witness', label: 'Co-Witness' },
                ] as Array<{ id: ChiModality; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateParams({ chiModality: m.id })}
                  className={`py-1.5 px-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                    params.chiModality === m.id
                      ? 'bg-[#172133] text-[#22D3EE]'
                      : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <p className="text-xs leading-relaxed text-[#8B9BB4]">
              {CHI_DESCRIPTIONS[params.chiModality]}
            </p>

            {/* Stranger Tissue Selector when Co-Culture is active */}
            {params.chiModality === 'co-culture' && (
              <div className="flex flex-col gap-1.5 mt-1">
                <span className="text-xs text-[#8B9BB4]">Stranger Tissue Guest</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#07090E] border border-[#1A2232] rounded-md">
                  {(
                    [
                      { id: 'schwann', label: 'Schwann' },
                      { id: 'commensal', label: 'Commensal' },
                      { id: 'hydrogel', label: 'Hydrogel' },
                    ] as Array<{ id: StrangerGuestType; label: string }>
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onUpdateParams({ strangerGuest: g.id })}
                      className={`py-1 px-1.5 text-xs rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                        params.strangerGuest === g.id
                          ? 'bg-[#112A24] text-[#34D399]'
                          : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Biophysical Milieu Parameters */}
          <div className="flex flex-col gap-3.5 pt-4 border-t border-[#1A2232]">
            <span className="text-xs font-medium text-[#CBD5E1]">Milieu Conditions</span>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B9BB4]">Openness (χ Valence)</span>
                <span className="font-mono tabular-nums text-[#E2E8F0]">
                  {Math.round(params.openness * 100)} <span className="text-[#64748B]">%</span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={params.openness}
                onChange={(e) => onUpdateParams({ openness: parseFloat(e.target.value) })}
                className="lab-slider"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B9BB4]">Matrix Stiffness</span>
                <span className="font-mono tabular-nums text-[#E2E8F0]">
                  {Math.round(params.stiffnessPa)} <span className="text-[#64748B]">Pa</span>
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={450}
                step={5}
                value={params.stiffnessPa}
                onChange={(e) => onUpdateParams({ stiffnessPa: parseFloat(e.target.value) })}
                className="lab-slider"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B9BB4]">Retinoic Acid</span>
                <span className="font-mono tabular-nums text-[#E2E8F0]">
                  {params.retinoicAcidUm.toFixed(2)} <span className="text-[#64748B]">μM</span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={params.retinoicAcidUm}
                onChange={(e) => onUpdateParams({ retinoicAcidUm: parseFloat(e.target.value) })}
                className="lab-slider"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B9BB4]">
                  {params.chiModality === 'co-witness'
                    ? 'Mirror Echo Gain'
                    : params.chiModality === 'co-culture'
                      ? 'Guest Coupling Reach'
                      : 'Gradient Diffusion'}
                </span>
                <span className="font-mono tabular-nums text-[#E2E8F0]">
                  {Math.round(params.resonanceGain * 100)} <span className="text-[#64748B]">%</span>
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.02}
                value={params.resonanceGain}
                onChange={(e) => onUpdateParams({ resonanceGain: parseFloat(e.target.value) })}
                className="lab-slider"
              />
            </label>

            {/* 2D Neural Monolayer Cleft Toggle */}
            <div className="flex items-center justify-between pt-2">
              <div className="flex flex-col">
                <span className="text-xs text-[#CBD5E1]">Neural Monolayer Cleft</span>
                <span className="text-[11px] text-[#64748B]">
                  Observe unscripted 100 μm gap bridging
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={params.neuralCleftActive}
                onClick={() => onUpdateParams({ neuralCleftActive: !params.neuralCleftActive })}
                className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                  params.neuralCleftActive
                    ? 'bg-[#102922] border-[#34D399]/50 text-[#34D399]'
                    : 'bg-[#07090E] border-[#1E2738] text-[#8B9BB4] hover:text-[#E2E8F0]'
                }`}
              >
                {params.neuralCleftActive ? 'Active' : 'Off'}
              </button>
            </div>
          </div>
        </div>

        {/* Playback & Seeding Bar */}
        <div className="p-4 border-t border-[#1A2232] bg-[#080B12] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={handleAddWildType}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded border border-[#1E2738] text-[#CBD5E1] hover:border-[#2E3D57] hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Spheroid</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              onResetDish();
            }}
            aria-label="Reset dish"
            title="Reset dish"
            className="inline-flex items-center justify-center p-2 text-xs rounded border border-[#1E2738] text-[#8B9BB4] hover:border-[#2E3D57] hover:text-[#E2E8F0] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Center Microscopy Stage + Bottom Live Observables */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#07090E]">
        {/* Stage Layer & Mode Bar */}
        <div className="px-5 py-2.5 border-b border-[#1A2232] bg-[#090D15] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#8B9BB4]">
            <span className="text-[#E2E8F0] font-medium">Darkfield Suspension</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {latest.totalCount} collectives
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Eversion {latest.meanEversionPct.toFixed(0)}%
            </span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-[#64748B]">
              Click to offer χ · Shift-click to seed spheroid
            </span>
          </div>

          <div className="flex items-center gap-1 bg-[#07090E] p-0.5 rounded border border-[#1A2232]">
            {(
              [
                { key: 'flowField', label: 'Flow Field' },
                { key: 'bioelectric', label: 'Bioelectric' },
                { key: 'trophicLinks', label: 'Trophic Links' },
                { key: 'labels', label: 'Labels' },
              ] as Array<{ key: keyof LayerVisibility; label: string }>
            ).map((layer) => (
              <button
                key={layer.key}
                type="button"
                onClick={() => toggleLayer(layer.key)}
                className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                  layers[layer.key]
                    ? 'bg-[#161F30] text-[#F8FAFC]'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                {layer.label}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Microscopy Canvas */}
        <div
          ref={stageWrapperRef}
          className="relative flex-1 min-h-[420px] lg:min-h-[490px] w-full overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            onClick={handleStageClick}
            onMouseMove={handlePointerMove}
            onMouseLeave={() => setCursorProbe(null)}
            className="block w-full h-full cursor-crosshair"
          />

          {/* Compact Specimen Inspector (appears when clicking a spheroid) */}
          {inspected && (
            <div className="absolute top-4 right-4 w-[272px] bg-[#0B0F17]/95 border border-[#243248] rounded p-4 text-xs">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#1A2232]">
                <div>
                  <div className="font-mono text-[#22D3EE] text-[11px]">
                    {inspected.label}
                    {inspected.isAuggentCluster ? ' ⋈ χ' : ''}
                  </div>
                  <div className="font-display text-sm text-[#F8FAFC] mt-0.5">
                    {MORPHOTYPE_NAMES[inspected.morphotype]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close inspector"
                  className="p-1 text-[#64748B] hover:text-[#E2E8F0] transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-y-2 gap-x-3 py-3 font-mono tabular-nums">
                <div>
                  <div className="text-[10px] text-[#64748B]">Polarity</div>
                  <div className="text-[#E2E8F0]">
                    {inspected.eversion > 0.52 ? 'Apical-Out' : 'Apical-In'} ({Math.round(inspected.eversion * 100)}%)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">Membrane Vmem</div>
                  <div className="text-[#F59E0B]">{inspected.vmem.toFixed(1)} mV</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">Vortex Γ</div>
                  <div className="text-[#22D3EE]">{inspected.vortexStrength.toFixed(1)} μm²/s</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">Displacement</div>
                  <div className="text-[#E2E8F0]">{inspected.speedUmPerSec.toFixed(1)} μm/s</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">χ Coupling</div>
                  <div className="text-[#34D399]">{Math.round(inspected.chiCoupling * 100)}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B]">Resonant Links</div>
                  <div className="text-[#E2E8F0]">{inspected.resonantPartners}</div>
                </div>
              </div>

              <p className="pt-2.5 border-t border-[#1A2232] text-[11px] leading-relaxed text-[#8B9BB4]">
                {inspected.morphotype === 'contemplative'
                  ? 'Uniform ciliary coat cancels net thrust, sustaining a toroidal listening vortex that anchors orbiting neighbors.'
                  : inspected.morphotype === 'circler'
                    ? 'Asymmetric ciliary arc generates sustained orbital sweeps drawn toward anchoring vortices.'
                    : 'Polarized ciliary tuft drives exploratory cruising across gradients and neural scratch gaps.'}
              </p>
            </div>
          )}

          {/* Live Cursor Micro-Probe Coordinates */}
          {cursorProbe && (
            <div className="pointer-events-none absolute bottom-3.5 right-4 font-mono tabular-nums text-[11px] text-[#8B9BB4] bg-[#07090E]/85 px-2.5 py-1 rounded border border-[#1A2232]">
              x {cursorProbe.xUm.toFixed(0)} μm · y {cursorProbe.yUm.toFixed(0)} μm · Vmem{' '}
              {cursorProbe.vmem.toFixed(1)} mV
            </div>
          )}
        </div>

        {/* Bottom Telemetry & Phase-Space Tray */}
        <section className="border-t border-[#1A2232] bg-[#0B0F17] px-5 py-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
            {/* 4 Empirical Metrics */}
            <div className="xl:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#8B9BB4]">Contemplative Attractors</span>
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-xl font-semibold text-[#F59E0B]">
                    {latest.contemplativePct.toFixed(1)}
                  </span>
                  <span className="text-xs text-[#64748B]">%</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  {latest.contemplativeCount} of {latest.totalCount} anchoring
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#8B9BB4]">Mean Vmem</span>
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-xl font-semibold text-[#E2E8F0]">
                    {latest.meanVmemMv.toFixed(1)}
                  </span>
                  <span className="text-xs text-[#64748B]">mV</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  Γ {latest.meanVortexCirculation.toFixed(1)} μm²/s
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#8B9BB4]">Phase Coherence</span>
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-xl font-semibold text-[#22D3EE]">
                    {latest.kuramotoR.toFixed(2)}
                  </span>
                  <span className="text-xs text-[#64748B]">R</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  {latest.auggentClusterCount} Auggent-clusters
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#8B9BB4]">
                  {params.neuralCleftActive ? 'Neural Cleft Bridge' : 'Active χ Couplings'}
                </span>
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-xl font-semibold text-[#34D399]">
                    {params.neuralCleftActive
                      ? latest.cleftClosurePct.toFixed(1)
                      : latest.activeCouplings}
                  </span>
                  <span className="text-xs text-[#64748B]">
                    {params.neuralCleftActive ? '%' : 'links'}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                  {params.neuralCleftActive
                    ? `${latest.activeCouplings} active links`
                    : `${latest.circlerCount} orbit · ${latest.cruiserCount} cruise`}
                </span>
              </div>
            </div>

            {/* Live SVG Charts */}
            <div className="xl:col-span-6">
              <TelemetryCharts
                history={sim.history}
                spheroids={sim.spheroids}
                selectedId={selectedId}
                onSelectSpheroid={(id) => setSelectedId(id)}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
