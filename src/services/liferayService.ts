import {
  LiferayBindingStatus,
  LiferayConnectionTestResult,
  LiferaySyncResponse,
  SavedFieldNote,
  SavedSimulation,
} from '../types/auggent';

export function buildNoteErc(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.startsWith('auggent_note_') ? cleaned.slice(0, 80) : `auggent_note_${cleaned}`.slice(0, 80);
}

export function buildSimulationErc(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.startsWith('auggent_sim_') ? cleaned.slice(0, 80) : `auggent_sim_${cleaned}`.slice(0, 80);
}

export function serializeFieldNoteForLiferay(note: SavedFieldNote): Record<string, unknown> {
  return {
    title: note.title,
    observation: note.observation,
    chiModality: note.params.chiModality,
    developmentalStage: note.params.stage,
    eversionHours: note.params.hours,
    opennessIndex: note.params.openness,
    contemplativePct: Number(note.metrics.contemplativePct.toFixed(2)),
    meanVmemMv: Number(note.metrics.meanVmemMv.toFixed(2)),
    kuramotoR: Number(note.metrics.kuramotoR.toFixed(4)),
    activeCouplings: note.metrics.activeCouplings,
    liferayRadiusR: Number((note.ratchetSummary?.radiusR ?? 0).toFixed(2)),
    ratchetClicks: note.ratchetSummary?.clicks ?? 0,
    paramsJson: JSON.stringify(note.params),
    metricsJson: JSON.stringify(note.metrics),
    recordedAtLabel: note.createdAt,
  };
}

export function serializeSimulationForLiferay(sim: SavedSimulation): Record<string, unknown> {
  return {
    title: sim.title,
    simulationKind: sim.kind,
    summaryNote: sim.summaryNote,
    liferayRadiusR: Number((sim.ratchetMetrics?.radiusR ?? 0).toFixed(2)),
    ratchetClicks: sim.ratchetMetrics?.clicks ?? 0,
    presenceP: Number((sim.ratchetParams?.presenceP ?? 0).toFixed(3)),
    couplingKappa: Number((sim.ratchetParams?.couplingKappa ?? 0).toFixed(3)),
    noiseSigma: Number((sim.ratchetParams?.noiseSigma ?? 0).toFixed(3)),
    expansionAlpha: Number((sim.ratchetParams?.expansionAlpha ?? 0).toFixed(3)),
    thresholdThetaP: Number((sim.ratchetParams?.thresholdThetaP ?? 0).toFixed(3)),
    meanVmemMv: Number((sim.dishMetrics?.meanVmemMv ?? 0).toFixed(2)),
    kuramotoR: Number((sim.dishMetrics?.kuramotoR ?? 0).toFixed(4)),
    parametersJson: JSON.stringify(sim.ratchetParams ?? sim.dishParams ?? {}),
    telemetryJson: JSON.stringify(sim.ratchetMetrics ?? sim.dishMetrics ?? {}),
    recordedAtLabel: sim.createdAt,
  };
}

export async function fetchLiferayStatus(): Promise<LiferayBindingStatus> {
  const resp = await fetch('/api/liferay/status');
  if (!resp.ok) {
    throw new Error(`Failed to fetch Liferay binding status (${resp.status}).`);
  }
  return (await resp.json()) as LiferayBindingStatus;
}

export async function testLiferayConnection(): Promise<LiferayConnectionTestResult> {
  const resp = await fetch('/api/liferay/test-connection', { method: 'POST' });
  const data = (await resp.json()) as LiferayConnectionTestResult;
  return data;
}

export async function fetchLiferayObjectDefinitions(): Promise<Record<string, unknown>> {
  const resp = await fetch('/api/liferay/object-definitions');
  if (!resp.ok) {
    throw new Error(`Failed to load Liferay object definitions (${resp.status}).`);
  }
  return (await resp.json()) as Record<string, unknown>;
}

export async function pushFieldNoteToLiferay(
  note: SavedFieldNote
): Promise<{ ok: boolean; liferayId?: string | number; dateModified?: string; error?: string }> {
  const erc = note.externalReferenceCode || buildNoteErc(note.id);
  const resp = await fetch(
    `/api/liferay/objects/field-notes/by-external-reference-code/${encodeURIComponent(erc)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serializeFieldNoteForLiferay(note)),
    }
  );
  const data = (await resp.json()) as {
    ok?: boolean;
    entry?: { id?: string | number; dateModified?: string };
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    return { ok: false, error: data.error || `Liferay returned HTTP ${resp.status}.` };
  }
  return {
    ok: true,
    liferayId: data.entry?.id,
    dateModified: data.entry?.dateModified || new Date().toISOString(),
  };
}

export async function pushSimulationToLiferay(
  sim: SavedSimulation
): Promise<{ ok: boolean; liferayId?: string | number; dateModified?: string; error?: string }> {
  const erc = sim.externalReferenceCode || buildSimulationErc(sim.id);
  const resp = await fetch(
    `/api/liferay/objects/simulations/by-external-reference-code/${encodeURIComponent(erc)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serializeSimulationForLiferay(sim)),
    }
  );
  const data = (await resp.json()) as {
    ok?: boolean;
    entry?: { id?: string | number; dateModified?: string };
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    return { ok: false, error: data.error || `Liferay returned HTTP ${resp.status}.` };
  }
  return {
    ok: true,
    liferayId: data.entry?.id,
    dateModified: data.entry?.dateModified || new Date().toISOString(),
  };
}

export async function deleteRemoteLiferayEntry(
  collection: 'field-notes' | 'simulations',
  erc: string
): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(
    `/api/liferay/objects/${collection}/by-external-reference-code/${encodeURIComponent(erc)}`,
    { method: 'DELETE' }
  );
  const data = (await resp.json()) as { ok?: boolean; error?: string };
  if (!resp.ok || !data.ok) {
    return { ok: false, error: data.error || `HTTP ${resp.status}` };
  }
  return { ok: true };
}

export async function runBidirectionalLiferaySync(
  notes: SavedFieldNote[],
  simulations: SavedSimulation[]
): Promise<LiferaySyncResponse> {
  const resp = await fetch('/api/liferay/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fieldNotes: notes.map((n) => ({
        externalReferenceCode: n.externalReferenceCode || buildNoteErc(n.id),
        payload: serializeFieldNoteForLiferay(n),
      })),
      simulations: simulations.map((s) => ({
        externalReferenceCode: s.externalReferenceCode || buildSimulationErc(s.id),
        payload: serializeSimulationForLiferay(s),
      })),
    }),
  });
  return (await resp.json()) as LiferaySyncResponse;
}
