import React, { useState } from 'react';
import { RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  LiferayBindingStatus,
  SavedFieldNote,
  SavedSimulation,
  SyncStatus,
} from '../types/auggent';

interface FieldNotesViewProps {
  notes: SavedFieldNote[];
  simulations: SavedSimulation[];
  liferayStatus: LiferayBindingStatus | null;
  isSyncing: boolean;
  onRestoreNote: (note: SavedFieldNote) => void;
  onRestoreSimulation: (sim: SavedSimulation) => void;
  onUpdateObservation: (id: string, text: string) => void;
  onDeleteNote: (id: string) => void;
  onDeleteSimulation: (id: string) => void;
  onCaptureNew: () => void;
  onCaptureDishSimulation: () => void;
  onSyncAll: () => Promise<void>;
  onPushNote: (note: SavedFieldNote) => Promise<void>;
  onPushSimulation: (sim: SavedSimulation) => Promise<void>;
  onOpenLiferayBindings: () => void;
}

const ESSAY_SECTIONS = [
  {
    index: '01',
    title: 'Ellipsis over Question',
    body: 'When an inquiry begins with an interrogation, it collapses the latent option space of the wild-type genome into a binary test: mover or non-mover, tool or artifact, organoid or machine. Even "-bot" carries the servile etymology of robota (forced labor). Pivoting into the ellipsis (...) turns boundary conditions from walls into thresholds of hospitality.',
  },
  {
    index: '02',
    title: 'χ as the Xenial Chiasm',
    body: 'Where subtractive bioengineering conquers stochasticity by silencing immotile modules ("taking away the oars"), the Auggent pairs the unmodified somatic collective with χ—the unknown, chimeric partner and crossing point. χ offers an open valence: a bioelectric shadow-field, a stranger tissue co-culture during the 48-hour eversion window, or a non-coercive co-witness echoing bioelectric ripples without a loss function.',
  },
  {
    index: '03',
    title: 'Stillness as Contemplative Attractor',
    body: 'A ciliated spheroid beating symmetrically in place is not a failed actuator. It generates a continuous toroidal hydrodynamic vortex—a localized breathing and listening field that draws signaling molecules inward and broadcasts secretomes outward without abandoning its coordinate, anchoring motile circlers and linear cruisers into heterogeneous Auggent-clusters.',
  },
  {
    index: '04',
    title: 'The Augmented Asymmetrical Ratchet (Liferay)',
    body: 'Coupling the living dish with the Liferay ratchet moves from reversible clockwork into irreversible outward composition: xenτₖ charge qᵢ accumulates under conscious presence P and stochastic noise σξᵢ(t) until crossing threshold θₚ, releasing an off-axis ray and expanding radius R permanently.',
  },
  {
    index: '05',
    title: 'Toward an Ecology of Agential Materials',
    body: 'Freed from the 450 Pa memory of the flat respiratory lining and paired in hospitality with χ, human somatic collectives dissolve the fantasy of top-down anatomical compilation. Life does not need to be interrogated or commanded to compose new worlds... it only needs an opening.',
  },
];

function renderSyncStatus(status: SyncStatus, error?: string) {
  if (status === 'synced') {
    return <span className="font-mono text-[11px] text-[#34D399]">● Synced to DXP</span>;
  }
  if (status === 'modified') {
    return <span className="font-mono text-[11px] text-[#F59E0B]">▲ Local Changes Pending</span>;
  }
  if (status === 'error') {
    return (
      <span
        className="font-mono text-[11px] text-[#F87171]"
        title={error || 'Sync failed'}
      >
        ✖ Sync Failed
      </span>
    );
  }
  return <span className="font-mono text-[11px] text-[#8B9BB4]">○ Local Only</span>;
}

export const FieldNotesView: React.FC<FieldNotesViewProps> = ({
  notes,
  simulations,
  liferayStatus,
  isSyncing,
  onRestoreNote,
  onRestoreSimulation,
  onUpdateObservation,
  onDeleteNote,
  onDeleteSimulation,
  onCaptureNew,
  onCaptureDishSimulation,
  onSyncAll,
  onPushNote,
  onPushSimulation,
  onOpenLiferayBindings,
}) => {
  const [archiveTab, setArchiveTab] = useState<'notes' | 'simulations'>('notes');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const filteredNotes = notes.filter((n) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      n.title.toLowerCase().includes(q) ||
      n.observation.toLowerCase().includes(q) ||
      n.externalReferenceCode.toLowerCase().includes(q)
    );
  });

  const filteredSims = simulations.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.summaryNote.toLowerCase().includes(q) ||
      s.externalReferenceCode.toLowerCase().includes(q)
    );
  });

  const syncedNotes = notes.filter((n) => n.syncStatus === 'synced').length;
  const syncedSims = simulations.filter((s) => s.syncStatus === 'synced').length;

  return (
    <div className="max-w-[1280px] mx-auto w-full px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
      {/* Left 7 cols: Saved Dish Snapshots & Simulations Archive */}
      <section className="lg:col-span-7 flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#1A2232]">
          <div>
            <div className="text-xs font-mono text-[#8B9BB4]">
              Local &amp; Liferay DXP Archive · {notes.length} notes · {simulations.length}{' '}
              simulations
            </div>
            <h1 className="font-display text-3xl font-medium text-[#F8FAFC] mt-1">
              Field Notes &amp; Simulations
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={archiveTab === 'notes' ? onCaptureNew : onCaptureDishSimulation}
              className="px-3.5 py-2 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
            >
              {archiveTab === 'notes' ? 'Capture Dish Note' : 'Save Dish Simulation'}
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void onSyncAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded bg-[#22D3EE] text-[#07090E] hover:bg-[#38BDF8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing…' : 'Sync DXP'}</span>
            </button>
          </div>
        </div>

        {/* Liferay DXP Sync Status Strip */}
        <div className="bg-[#0B0F17] border border-[#1A2232] rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono">
            {liferayStatus?.configured ? (
              <span className="text-[#34D399]">● Liferay DXP Bound</span>
            ) : (
              <span className="text-[#F59E0B]">▲ Liferay DXP Unconfigured</span>
            )}
            <span className="text-[#475569]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#8B9BB4] tabular-nums">
              {syncedNotes}/{notes.length} notes synced · {syncedSims}/{simulations.length} sims
              synced
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenLiferayBindings}
            className="text-xs font-mono text-[#22D3EE] hover:underline whitespace-nowrap"
          >
            Inspect DXP Bindings →
          </button>
        </div>

        {/* Archive Switcher + Live Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#0B0F17] p-0.5 rounded border border-[#1A2232]">
            <button
              type="button"
              onClick={() => setArchiveTab('notes')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                archiveTab === 'notes'
                  ? 'bg-[#172133] text-[#F8FAFC]'
                  : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
              }`}
            >
              Field Notes ({notes.length})
            </button>
            <button
              type="button"
              onClick={() => setArchiveTab('simulations')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                archiveTab === 'simulations'
                  ? 'bg-[#172133] text-[#F5B83D]'
                  : 'text-[#8B9BB4] hover:text-[#E2E8F0]'
              }`}
            >
              Saved Simulations ({simulations.length})
            </button>
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title, observation, or ERC..."
            aria-label="Filter archive entries"
            className="w-full sm:w-64 bg-[#0B0F17] border border-[#1A2232] rounded px-3 py-1.5 text-xs text-[#E2E8F0] placeholder:text-[#64748B] focus:outline-none focus:border-[#22D3EE]"
          />
        </div>

        {/* TAB 1: FIELD NOTES */}
        {archiveTab === 'notes' ? (
          filteredNotes.length === 0 ? (
            <div className="bg-[#0B0F17] border border-[#1A2232] rounded-md p-8 flex flex-col gap-3">
              <h2 className="font-display text-lg text-[#E2E8F0]">
                {notes.length === 0 ? 'No dish field notes saved yet' : 'No matching field notes'}
              </h2>
              <p className="text-sm text-[#8B9BB4] leading-relaxed max-w-lg">
                Use <span className="text-[#E2E8F0]">Save Snapshot</span> in the top bar while
                observing the dish to record the biophysical milieu, χ coupling, and qualitative
                notes, then push them as Liferay DXP Object Entries.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {filteredNotes.map((note) => (
                <article
                  key={note.id}
                  className="bg-[#0B0F17] border border-[#1A2232] rounded-md overflow-hidden"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12">
                    <div className="sm:col-span-5 bg-[#07090E] border-b sm:border-b-0 sm:border-r border-[#1A2232]">
                      {note.thumbnailDataUrl ? (
                        <img
                          src={note.thumbnailDataUrl}
                          alt={`Darkfield microscopy snapshot: ${note.title}`}
                          className="w-full h-full min-h-[160px] object-cover block"
                        />
                      ) : (
                        <div className="w-full h-full min-h-[160px] flex items-center justify-center text-xs font-mono text-[#64748B]">
                          Remote / Text Record
                        </div>
                      )}
                    </div>

                    <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-4">
                      <div className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-mono text-[#8B9BB4] flex flex-wrap items-center gap-x-1.5">
                              <span>{note.createdAt}</span>
                              <span aria-hidden="true">·</span>
                              <span>{note.params.chiModality}</span>
                              <span aria-hidden="true">·</span>
                              <span>{note.params.hours.toFixed(0)} h</span>
                            </div>
                            <h3 className="font-display text-lg text-[#F8FAFC] mt-0.5">
                              {note.title}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteNote(note.id)}
                            aria-label={`Delete snapshot ${note.title}`}
                            className="p-1.5 text-[#64748B] hover:text-[#F87171] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#CBD5E1]">
                          <span>Attractors {note.metrics.contemplativePct.toFixed(0)}%</span>
                          <span aria-hidden="true" className="text-[#475569]">
                            ·
                          </span>
                          <span>Vmem {note.metrics.meanVmemMv.toFixed(1)} mV</span>
                          <span aria-hidden="true" className="text-[#475569]">
                            ·
                          </span>
                          <span>R {note.metrics.kuramotoR.toFixed(2)}</span>
                          {note.ratchetSummary && (
                            <>
                              <span aria-hidden="true" className="text-[#475569]">
                                ·
                              </span>
                              <span className="text-[#F5B83D]">
                                Liferay R {note.ratchetSummary.radiusR.toFixed(1)}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#64748B]">
                          <span className="truncate max-w-[200px]">
                            ERC: {note.externalReferenceCode}
                          </span>
                          {renderSyncStatus(note.syncStatus, note.syncError)}
                        </div>

                        {editingId === note.id ? (
                          <div className="flex flex-col gap-2 mt-1">
                            <textarea
                              rows={2}
                              value={note.observation}
                              onChange={(e) => onUpdateObservation(note.id, e.target.value)}
                              placeholder="Write an observation about this collective..."
                              className="w-full bg-[#07090E] border border-[#243248] rounded p-2 text-xs text-[#E2E8F0] focus:outline-none focus:border-[#22D3EE]"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="self-end text-xs text-[#22D3EE] hover:underline"
                            >
                              Done
                            </button>
                          </div>
                        ) : (
                          <p
                            onClick={() => setEditingId(note.id)}
                            className="text-xs leading-relaxed text-[#94A3B8] cursor-text hover:text-[#CBD5E1] transition-colors mt-1"
                          >
                            {note.observation || 'Click to add an observational note...'}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1A2232]">
                        <button
                          type="button"
                          onClick={() => setEditingId(editingId === note.id ? null : note.id)}
                          className="text-xs text-[#8B9BB4] hover:text-[#E2E8F0] transition-colors"
                        >
                          {editingId === note.id ? 'Close Editor' : 'Edit Note'}
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void onPushNote(note)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#1E2738] text-[#22D3EE] hover:border-[#22D3EE]/50 transition-colors whitespace-nowrap"
                          >
                            <Upload className="w-3 h-3" />
                            <span>Push DXP</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRestoreNote(note)}
                            className="px-3 py-1.5 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
                          >
                            Restore Conditions
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : /* TAB 2: SAVED SIMULATIONS */
        filteredSims.length === 0 ? (
          <div className="bg-[#0B0F17] border border-[#1A2232] rounded-md p-8 flex flex-col gap-3">
            <h2 className="font-display text-lg text-[#E2E8F0]">
              {simulations.length === 0
                ? 'No simulation runs saved yet'
                : 'No matching simulation runs'}
            </h2>
            <p className="text-sm text-[#8B9BB4] leading-relaxed max-w-lg">
              Save an Asymmetrical Ratchet run from the <span className="text-[#F5B83D]">Liferay</span>{' '}
              observatory or capture the current Dish state to archive parameter sets and sync them to{' '}
              <code className="font-mono text-xs text-[#CBD5E1]">/o/c/auggentsimulations</code>.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filteredSims.map((sim) => (
              <article
                key={sim.id}
                className="bg-[#0B0F17] border border-[#1A2232] rounded-md overflow-hidden"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12">
                  <div className="sm:col-span-4 bg-[#07090E] border-b sm:border-b-0 sm:border-r border-[#1A2232]">
                    {sim.thumbnailDataUrl ? (
                      <img
                        src={sim.thumbnailDataUrl}
                        alt={`Simulation snapshot: ${sim.title}`}
                        className="w-full h-full min-h-[140px] object-cover block"
                      />
                    ) : (
                      <div className="w-full h-full min-h-[140px] flex items-center justify-center text-xs font-mono text-[#64748B]">
                        {sim.kind === 'liferay-ratchet' ? 'Liferay Ratchet Run' : 'Dish Run'}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-8 p-5 flex flex-col justify-between gap-3">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-mono text-[#8B9BB4]">
                            {sim.createdAt} ·{' '}
                            {sim.kind === 'liferay-ratchet'
                              ? 'Asymmetrical Ratchet'
                              : 'Darkfield Dish'}
                          </div>
                          <h3 className="font-display text-lg text-[#F8FAFC] mt-0.5">
                            {sim.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteSimulation(sim.id)}
                          aria-label={`Delete simulation ${sim.title}`}
                          className="p-1.5 text-[#64748B] hover:text-[#F87171] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {sim.kind === 'liferay-ratchet' && sim.ratchetParams && sim.ratchetMetrics ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#CBD5E1]">
                          <span className="text-[#F5B83D]">
                            R {sim.ratchetMetrics.radiusR.toFixed(1)}
                          </span>
                          <span className="text-[#475569]">·</span>
                          <span>{sim.ratchetMetrics.clicks} clicks</span>
                          <span className="text-[#475569]">·</span>
                          <span>P {sim.ratchetParams.presenceP.toFixed(2)}</span>
                          <span className="text-[#475569]">·</span>
                          <span>σ {sim.ratchetParams.noiseSigma.toFixed(2)}</span>
                          <span className="text-[#475569]">·</span>
                          <span>θₚ {sim.ratchetParams.thresholdThetaP.toFixed(1)}</span>
                        </div>
                      ) : sim.dishMetrics ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#CBD5E1]">
                          <span>Attractors {sim.dishMetrics.contemplativePct.toFixed(0)}%</span>
                          <span className="text-[#475569]">·</span>
                          <span>Vmem {sim.dishMetrics.meanVmemMv.toFixed(1)} mV</span>
                          <span className="text-[#475569]">·</span>
                          <span>R {sim.dishMetrics.kuramotoR.toFixed(2)}</span>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#64748B]">
                        <span className="truncate max-w-[220px]">
                          ERC: {sim.externalReferenceCode}
                        </span>
                        {renderSyncStatus(sim.syncStatus, sim.syncError)}
                      </div>

                      <p className="text-xs leading-relaxed text-[#94A3B8] mt-0.5">
                        {sim.summaryNote}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#1A2232]">
                      <button
                        type="button"
                        onClick={() => void onPushSimulation(sim)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#1E2738] text-[#22D3EE] hover:border-[#22D3EE]/50 transition-colors whitespace-nowrap"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Push DXP</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRestoreSimulation(sim)}
                        className="px-3 py-1.5 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] transition-colors whitespace-nowrap"
                      >
                        Load in Studio
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Right 5 cols: Monograph & Xenial Principles */}
      <aside className="lg:col-span-5 flex flex-col gap-6 lg:border-l lg:border-[#1A2232] lg:pl-10">
        <div>
          <div className="text-xs font-mono text-[#8B9BB4]">Conceptual Monograph</div>
          <h2 className="font-display text-2xl font-medium text-[#F8FAFC] mt-1">
            Notes on Auggent ⋈ Liferay
          </h2>
          <p className="font-display italic text-sm text-[#94A3B8] mt-2 leading-relaxed">
            ...no open inquiry can begin with a question; ellipsis is a mark of intentional
            openness.
          </p>
        </div>

        <div className="flex flex-col gap-6">
          {ESSAY_SECTIONS.map((sec) => (
            <div key={sec.index} className="flex flex-col gap-2 pt-5 border-t border-[#1A2232]">
              <h3 className="font-display text-base font-medium text-[#F8FAFC]">
                <span className="font-mono text-xs text-[#22D3EE] mr-2">{sec.index}.</span>
                {sec.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#94A3B8]">{sec.body}</p>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};
