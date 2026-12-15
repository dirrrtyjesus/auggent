import React, { useState } from 'react';
import { Spheroid, TelemetrySnapshot } from '../types/auggent';

interface TelemetryChartsProps {
  history: TelemetrySnapshot[];
  spheroids: Spheroid[];
  selectedId: string | null;
  onSelectSpheroid: (id: string) => void;
}

export const TelemetryCharts: React.FC<TelemetryChartsProps> = ({
  history,
  spheroids,
  selectedId,
  onSelectSpheroid,
}) => {
  const [chartMode, setChartMode] = useState<'timeseries' | 'morphospace'>('timeseries');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-[#8B9BB4]">
          <span className="font-medium text-[#E2E8F0]">
            {chartMode === 'timeseries' ? 'Collective Dynamics' : 'Morphospace Distribution'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {chartMode === 'timeseries'
              ? 'Synchronization R (amber) / Toroidal vortex (cyan)'
              : 'Velocity (μm/s) vs. listening vortex (μm²/s)'}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-[#07090E] p-0.5 rounded border border-[#1E2738] shrink-0">
          <button
            type="button"
            onClick={() => setChartMode('timeseries')}
            className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
              chartMode === 'timeseries'
                ? 'bg-[#161F30] text-[#F8FAFC]'
                : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
            }`}
          >
            Time Series
          </button>
          <button
            type="button"
            onClick={() => setChartMode('morphospace')}
            className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE] ${
              chartMode === 'morphospace'
                ? 'bg-[#161F30] text-[#F8FAFC]'
                : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
            }`}
          >
            Morphospace
          </button>
        </div>
      </div>

      {chartMode === 'timeseries' ? (
        <TimeSeriesSvg history={history} />
      ) : (
        <MorphospaceScatterSvg
          spheroids={spheroids}
          selectedId={selectedId}
          onSelectSpheroid={onSelectSpheroid}
        />
      )}
    </div>
  );
};

const TimeSeriesSvg: React.FC<{ history: TelemetrySnapshot[] }> = ({ history }) => {
  const w = 520;
  const h = 112;
  const padL = 34;
  const padR = 12;
  const padT = 10;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const samples = history.length > 1 ? history : [...history, ...(history[0] ? [history[0]] : [])];
  const count = Math.max(samples.length, 2);

  const kuramotoPath = samples
    .map((pt, idx) => {
      const x = padL + (idx / (count - 1)) * plotW;
      const y = padT + (1 - pt.kuramotoR) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const vortexPath = samples
    .map((pt, idx) => {
      const x = padL + (idx / (count - 1)) * plotW;
      const norm = Math.min(1, pt.meanVortexCirculation / 55);
      const y = padT + (1 - norm) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const latest = samples[samples.length - 1];

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-[112px] bg-[#07090E] border border-[#1A2232] rounded"
      role="img"
      aria-label="Live time series of bioelectric synchronization and toroidal vortex strength"
    >
      {/* Horizontal grid lines */}
      {[0, 0.5, 1].map((v) => {
        const y = padT + (1 - v) * plotH;
        return (
          <g key={v}>
            <line
              x1={padL}
              y1={y}
              x2={w - padR}
              y2={y}
              stroke="#1A2232"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-[#64748B] text-[9px] font-mono"
            >
              {v.toFixed(1)}
            </text>
          </g>
        );
      })}

      {/* Vortex curve (cyan dashed) */}
      {vortexPath && (
        <path
          d={vortexPath}
          fill="none"
          stroke="#22D3EE"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          opacity="0.85"
        />
      )}

      {/* Kuramoto synchronization curve (amber solid) */}
      {kuramotoPath && (
        <path
          d={kuramotoPath}
          fill="none"
          stroke="#F59E0B"
          strokeWidth="1.75"
        />
      )}

      {/* Axis labels */}
      <text
        x={padL}
        y={h - 5}
        className="fill-[#64748B] text-[9px] font-mono"
      >
        WINDOW: {samples.length > 0 ? `${Math.round(samples[samples.length - 1].timestampSec)}s` : '0s'}
      </text>
      {latest && (
        <text
          x={w - padR}
          y={h - 5}
          textAnchor="end"
          className="fill-[#94A3B8] text-[9px] font-mono"
        >
          R = {latest.kuramotoR.toFixed(2)} · Γ = {latest.meanVortexCirculation.toFixed(1)} μm²/s
        </text>
      )}
    </svg>
  );
};

const MorphospaceScatterSvg: React.FC<{
  spheroids: Spheroid[];
  selectedId: string | null;
  onSelectSpheroid: (id: string) => void;
}> = ({ spheroids, selectedId, onSelectSpheroid }) => {
  const w = 520;
  const h = 112;
  const padL = 38;
  const padR = 14;
  const padT = 12;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxSpeed = 52; // μm/s
  const maxVortex = 65; // μm²/s

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-[112px] bg-[#07090E] border border-[#1A2232] rounded"
      role="img"
      aria-label="2D Morphospace scatter plot comparing locomotion speed to toroidal vortex circulation"
    >
      {/* Subtle contemplative attractor basin highlight on left */}
      <rect
        x={padL}
        y={padT}
        width={plotW * 0.24}
        height={plotH}
        fill="#F59E0B"
        fillOpacity="0.06"
      />
      <line
        x1={padL + plotW * 0.24}
        y1={padT}
        x2={padL + plotW * 0.24}
        y2={padT + plotH}
        stroke="#F59E0B"
        strokeOpacity="0.28"
        strokeDasharray="3 3"
      />
      <text
        x={padL + 6}
        y={padT + 11}
        className="fill-[#FBBF24] text-[8.5px] font-mono"
        opacity="0.8"
      >
        STILLNESS BASIN
      </text>

      {/* Axes */}
      <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} stroke="#1E2738" />
      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#1E2738" />

      {/* Spheroid points */}
      {spheroids.map((s) => {
        const cx = padL + Math.min(1, s.speedUmPerSec / maxSpeed) * plotW;
        const cy = padT + (1 - Math.min(1, s.vortexStrength / maxVortex)) * plotH;
        const isSel = s.id === selectedId;
        const fill =
          s.morphotype === 'contemplative'
            ? '#F59E0B'
            : s.morphotype === 'circler'
              ? '#22D3EE'
              : '#CBD5E1';

        return (
          <g
            key={s.id}
            className="cursor-pointer"
            onClick={() => onSelectSpheroid(s.id)}
          >
            {isSel && (
              <circle
                cx={cx}
                cy={cy}
                r={7}
                fill="none"
                stroke="#22D3EE"
                strokeWidth="1.2"
              />
            )}
            <circle
              cx={cx}
              cy={cy}
              r={s.isAuggentCluster ? 4.2 : 3.2}
              fill={fill}
              stroke={s.isAuggentCluster ? '#34D399' : '#07090E'}
              strokeWidth={s.isAuggentCluster ? 1.2 : 0.8}
              opacity="0.9"
            />
          </g>
        );
      })}

      {/* Axis labels */}
      <text
        x={padL + plotW / 2}
        y={h - 5}
        textAnchor="middle"
        className="fill-[#64748B] text-[9px] font-mono"
      >
        NET DISPLACEMENT VELOCITY (0 → 50 μm/s)
      </text>
      <text
        x={12}
        y={padT + plotH / 2}
        textAnchor="middle"
        transform={`rotate(-90 12 ${padT + plotH / 2})`}
        className="fill-[#64748B] text-[8.5px] font-mono"
      >
        VORTEX Γ
      </text>
    </svg>
  );
};
