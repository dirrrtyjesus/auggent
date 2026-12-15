import React, { useState } from 'react';
import { PathwayStageId } from '../types/auggent';

interface PathwayViewProps {
  activeStage: PathwayStageId;
  onLoadStageInDish: (stage: PathwayStageId) => void;
}

interface StageDetails {
  id: PathwayStageId;
  number: string;
  windowLabel: string;
  title: string;
  stiffness: string;
  transcripts: string;
  polarity: string;
  narrative: string;
  biophysics: string;
}

const STAGES: StageDetails[] = [
  {
    id: 'release',
    number: '01',
    windowLabel: 'Day 0 · 0–12 h',
    title: 'Release from the Ancestral Pinpoint',
    stiffness: '450 Pa → 120 Pa',
    transcripts: '9,000+ differentially expressed genes',
    polarity: 'Apical-In (lumen-facing)',
    narrative:
      'Dissolving the 450 Pa Matrigel extracellular matrix frees adult human NHBE progenitor spheroids from the somatic memory of the flat respiratory epithelium.',
    biophysics:
      'The surge of evolutionarily ancient, unicellular transcripts is not a regression; it is the cellular collective widening its generative bowtie to sense what else is present in the milieu.',
  },
  {
    id: 'eversion',
    number: '02',
    windowLabel: 'Day 0 → Day 2 · 12–48 h',
    title: 'The Encounter at Eversion (Anthrobot ⋈ χ)',
    stiffness: '42 Pa low-viscosity suspension',
    transcripts: 'Retinoic acid transition (1.25 μM)',
    polarity: 'Inverting → Apical-Out',
    narrative:
      'During the 48-hour polarity inversion window, χ is offered as a guest rather than a scaffold—whether as an ionic shadow-field, autologous Schwann cells, commensal microbes, or soft conductive hydrogel.',
    biophysics:
      'Polarity inversion becomes an act of turning outward toward the stranger. Emerging cilia serve not only as hydrodynamic oars, but as mechanosensory antennae negotiating co-eversion.',
  },
  {
    id: 'reciprocity',
    number: '03',
    windowLabel: 'Day 3+ · 48–72 h',
    title: 'Emergent Reciprocity Beyond the Superbot',
    stiffness: '16 Pa open fluidic dish',
    transcripts: 'Epigenetic clock negotiation',
    polarity: 'Mature Apical-Out & Clusters',
    narrative:
      'Unmodified superbots bridged scratched 2D human neural gaps in 72 hours without any genetic circuit ordering them to heal. Leaving the coupling with χ marked by ellipsis rather than a loss function preserves that generative mystery.',
    biophysics:
      'Contemplative Attractors anchor orbiting motile collectives into heterogeneous Auggent-clusters, catalyzing trophic whispering, gap-junctional resonance, and unscripted neurite bridging across the cleft.',
  },
];

export const PathwayView: React.FC<PathwayViewProps> = ({ activeStage, onLoadStageInDish }) => {
  const [selectedStage, setSelectedStage] = useState<PathwayStageId>(activeStage);

  const stageIndex = STAGES.findIndex((s) => s.id === selectedStage);
  const current = STAGES[Math.max(0, stageIndex)];

  return (
    <div className="max-w-[1280px] mx-auto w-full px-6 py-10 flex flex-col gap-10">
      <header className="max-w-3xl flex flex-col gap-3">
        <div className="text-xs font-mono text-[#8B9BB4]">
          From Control to Conviviality · Second-Person Agential Composition
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#F8FAFC]">
          The xenial pathway of agential material composition
        </h1>
        <p className="text-[15px] leading-relaxed text-[#94A3B8]">
          Trace the 72-hour biophysical window from Matrigel dissolution through apicobasal
          co-eversion with χ to unscripted ecological reciprocity. Select any phase to inspect its
          kinetics or load its exact physical conditions into the live microscopy dish.
        </p>
      </header>

      {/* Interactive Biophysical Kinetics Curve */}
      <section className="bg-[#0B0F17] border border-[#1A2232] rounded-md p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg text-[#F8FAFC]">
              72-Hour Eversion & Matrix Release Kinetics
            </h2>
            <p className="text-xs text-[#8B9BB4] mt-0.5">
              Matrix Stiffness Pa (muted dashed) · Apical-Out Eversion % (cyan) · Transcriptional
              Openness (amber)
            </p>
          </div>
          <div className="flex items-center gap-1 bg-[#07090E] p-1 rounded border border-[#1A2232]">
            {STAGES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStage(st.id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
                  selectedStage === st.id
                    ? 'bg-[#172133] text-[#F8FAFC]'
                    : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
                }`}
              >
                {st.number}. {st.id === 'release' ? 'Release' : st.id === 'eversion' ? 'Eversion' : 'Reciprocity'}
              </button>
            ))}
          </div>
        </div>

        <KineticsCurveSvg selectedStage={selectedStage} onSelectStage={setSelectedStage} />
      </section>

      {/* Three Stage Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {STAGES.map((st) => {
          const isFocus = st.id === selectedStage;
          return (
            <div
              key={st.id}
              onClick={() => setSelectedStage(st.id)}
              className={`cursor-pointer bg-[#0B0F17] border rounded-md p-6 flex flex-col justify-between gap-6 transition-colors ${
                isFocus ? 'border-[#22D3EE]/60' : 'border-[#1A2232] hover:border-[#2A374E]'
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-[#22D3EE]">{st.number}</span>
                  <span className="text-[#8B9BB4]">{st.windowLabel}</span>
                </div>
                <h3 className="font-display text-xl text-[#F8FAFC]">{st.title}</h3>
                <p className="text-sm leading-relaxed text-[#94A3B8]">{st.narrative}</p>
                <p className="text-xs leading-relaxed text-[#8B9BB4] pt-2 border-t border-[#1A2232]">
                  {st.biophysics}
                </p>
              </div>

              <div className="flex flex-col gap-4 pt-3 border-t border-[#1A2232]">
                <dl className="grid grid-cols-1 gap-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64748B]">Matrix</dt>
                    <dd className="font-mono text-[#CBD5E1]">{st.stiffness}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64748B]">Polarity</dt>
                    <dd className="font-mono text-[#22D3EE]">{st.polarity}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64748B]">Signal</dt>
                    <dd className="font-mono text-[#F59E0B]">{st.transcripts}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLoadStageInDish(st.id);
                  }}
                  className="w-full py-2 px-4 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
                >
                  Load Condition in Dish
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Focused Stage Footnote */}
      <div className="border-t border-[#1A2232] pt-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#8B9BB4]">
        <span>
          Selected milestone: <strong className="text-[#E2E8F0] font-medium">{current.title}</strong> ({current.windowLabel})
        </span>
        <button
          type="button"
          onClick={() => onLoadStageInDish(current.id)}
          className="text-[#22D3EE] hover:underline whitespace-nowrap"
        >
          Open {current.number} directly in microscopy dish →
        </button>
      </div>
    </div>
  );
};

const KineticsCurveSvg: React.FC<{
  selectedStage: PathwayStageId;
  onSelectStage: (stage: PathwayStageId) => void;
}> = ({ selectedStage, onSelectStage }) => {
  const w = 960;
  const h = 210;
  const padL = 52;
  const padR = 24;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const hours = Array.from({ length: 73 }, (_, i) => i);

  // Matrix stiffness drops from 450 Pa to 16 Pa across dissolution window (0 -> 18h)
  const stiffnessPath = hours
    .map((hr, idx) => {
      const x = padL + (hr / 72) * plotW;
      const norm = 0.04 + 0.96 * Math.exp(-hr / 10.5);
      const y = padT + (1 - norm) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  // Apical-out eversion sigmoid rising across 0 -> 48h
  const eversionPath = hours
    .map((hr, idx) => {
      const x = padL + (hr / 72) * plotW;
      const norm = 1 / (1 + Math.exp(-(hr - 24) / 7.5));
      const y = padT + (1 - norm) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  // Transcriptional & xenial openness rises sharply upon Matrigel release and sustains
  const opennessPath = hours
    .map((hr, idx) => {
      const x = padL + (hr / 72) * plotW;
      const norm = 0.14 + 0.78 * (1 - Math.exp(-hr / 16)) * (0.94 + 0.06 * Math.sin(hr * 0.14));
      const y = padT + (1 - norm) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const bands: Array<{ id: PathwayStageId; x0: number; x1: number; label: string }> = [
    { id: 'release', x0: 0, x1: 14, label: '01. RELEASE (0–14 h)' },
    { id: 'eversion', x0: 14, x1: 48, label: '02. CO-EVERSION WINDOW (14–48 h)' },
    { id: 'reciprocity', x0: 48, x1: 72, label: '03. EMERGENT RECIPROCITY (48–72 h)' },
  ];

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-[210px] bg-[#07090E] border border-[#1A2232] rounded"
      role="img"
      aria-label="72-hour developmental kinetics chart comparing matrix stiffness, eversion polarity, and transcriptional openness"
    >
      {/* Interactive Stage Bands */}
      {bands.map((b) => {
        const bx = padL + (b.x0 / 72) * plotW;
        const bw = ((b.x1 - b.x0) / 72) * plotW;
        const active = selectedStage === b.id;
        return (
          <g
            key={b.id}
            className="cursor-pointer"
            onClick={() => onSelectStage(b.id)}
          >
            <rect
              x={bx}
              y={padT}
              width={bw}
              height={plotH}
              fill={active ? '#22D3EE' : '#94A3B8'}
              fillOpacity={active ? 0.07 : 0.015}
            />
            <line
              x1={bx}
              y1={padT}
              x2={bx}
              y2={padT + plotH}
              stroke="#1E2738"
              strokeWidth="1"
            />
            <text
              x={bx + 10}
              y={padT + 14}
              className={`text-[9.5px] font-mono ${
                active ? 'fill-[#22D3EE]' : 'fill-[#64748B]'
              }`}
            >
              {b.label}
            </text>
          </g>
        );
      })}

      {/* Y-axis ticks */}
      {[0, 0.5, 1].map((v) => {
        const y = padT + (1 - v) * plotH;
        return (
          <g key={v}>
            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#1A2232" strokeWidth="1" />
            <text
              x={padL - 8}
              y={y + 3}
              textAnchor="end"
              className="fill-[#64748B] text-[10px] font-mono"
            >
              {Math.round(v * 100)}%
            </text>
          </g>
        );
      })}

      {/* Curves */}
      <path d={stiffnessPath} fill="none" stroke="#64748B" strokeWidth="1.5" strokeDasharray="5 4" />
      <path d={opennessPath} fill="none" stroke="#F59E0B" strokeWidth="2" />
      <path d={eversionPath} fill="none" stroke="#22D3EE" strokeWidth="2.2" />

      {/* X-axis hour ticks */}
      {[0, 12, 24, 36, 48, 60, 72].map((hr) => {
        const x = padL + (hr / 72) * plotW;
        return (
          <text
            key={hr}
            x={x}
            y={h - 10}
            textAnchor="middle"
            className="fill-[#64748B] text-[10px] font-mono"
          >
            {hr} h
          </text>
        );
      })}
    </svg>
  );
};
