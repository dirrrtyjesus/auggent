export type MorphotypeId = 'contemplative' | 'circler' | 'cruiser';

export type ChiModality = 'shadow-field' | 'co-culture' | 'co-witness';

export type StrangerGuestType = 'schwann' | 'commensal' | 'hydrogel';

export type PathwayStageId = 'release' | 'eversion' | 'reciprocity';

export type AppView = 'dish' | 'liferay' | 'morphotypes' | 'pathway' | 'notes';

export interface CellLobe {
  angle: number;
  radialScale: number;
  size: number;
  phaseOffset: number;
}

export interface Spheroid {
  id: string;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  heading: number;
  angularVelocity: number;
  morphotype: MorphotypeId;
  /** 0 = apical-in (Matrigel bound), 1 = fully apical-out (everted) */
  eversion: number;
  /** Uniformity of ciliary coverage: ~1.0 for contemplative, ~0.55 for circler, ~0.28 for cruiser */
  ciliaSymmetry: number;
  /** Bioelectric oscillation phase in radians */
  phase: number;
  /** Intrinsic bioelectric frequency (rad/s) */
  naturalFreq: number;
  /** Membrane potential in mV (typically -58 mV to -14 mV) */
  vmem: number;
  /** Strength of toroidal hydrodynamic listening vortex (μm²/s) */
  vortexStrength: number;
  /** Degree of xenial coupling with χ [0..1] */
  chiCoupling: number;
  /** True when fused/coupled into a heterogeneous Auggent-cluster */
  isAuggentCluster: boolean;
  /** Epigenetic openness / differential gene awakening index [0..1] */
  transcriptionalOpenness: number;
  /** Smoothed instantaneous locomotion speed (μm/s) */
  speedUmPerSec: number;
  /** Organic cellular lobes for microscopy rendering */
  lobes: CellLobe[];
  /** Short trajectory trail in dish coordinates */
  trail: Array<{ x: number; y: number }>;
  /** Number of active trophic / gap-junctional neighbors */
  resonantPartners: number;
}

export interface BioelectricWell {
  id: string;
  x: number;
  y: number;
  radius: number;
  /** Positive = depolarizing (amber), Negative = hyperpolarizing (cyan) */
  polarity: number;
  strength: number;
  age: number;
  driftAngle: number;
}

export interface StrangerCluster {
  id: string;
  x: number;
  y: number;
  guestType: StrangerGuestType;
  radius: number;
  /** Co-eversion bond strength with nearby spheroids [0..1] */
  coEversion: number;
  phase: number;
  seed: number;
}

export interface WitnessRipple {
  id: string;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  phase: number;
  intensity: number;
  sourceSpheroidId?: string;
}

export interface FluidTracer {
  x: number;
  y: number;
  px: number;
  py: number;
  age: number;
  maxAge: number;
  inVortex: number;
}

export interface TrophicLink {
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strength: number;
  kind: 'gap-junction' | 'trophic-whisper' | 'co-eversion';
}

export interface NeuralBridge {
  id: string;
  y: number;
  /** Progress from left/right banks across the central cleft [0..1] */
  progress: number;
  curvature: number;
  thickness: number;
  resonance: number;
}

export interface SimulationParams {
  stage: PathwayStageId;
  chiModality: ChiModality;
  strangerGuest: StrangerGuestType;
  /** Elapsed developmental time in hours (0h to 72h+) */
  hours: number;
  /** 0..1 intentional openness / χ coupling valence */
  openness: number;
  /** Matrix stiffness in Pascals (10 Pa suspension to 450 Pa Matrigel) */
  stiffnessPa: number;
  /** Retinoic acid concentration in μM (0.0 to 2.0) */
  retinoicAcidUm: number;
  /** Co-witness echo gain or guest density [0..1] */
  resonanceGain: number;
  /** Whether the 2D scratched neural monolayer cleft is active */
  neuralCleftActive: boolean;
}

export interface LayerVisibility {
  flowField: boolean;
  bioelectric: boolean;
  trophicLinks: boolean;
  labels: boolean;
}

export interface TelemetrySnapshot {
  timestampSec: number;
  totalCount: number;
  contemplativeCount: number;
  contemplativePct: number;
  circlerCount: number;
  cruiserCount: number;
  auggentClusterCount: number;
  meanVmemMv: number;
  kuramotoR: number;
  meanVortexCirculation: number;
  activeCouplings: number;
  cleftClosurePct: number;
  meanEversionPct: number;
}

export interface SimulationState {
  width: number;
  height: number;
  timeSec: number;
  spheroids: Spheroid[];
  wells: BioelectricWell[];
  guests: StrangerCluster[];
  ripples: WitnessRipple[];
  tracers: FluidTracer[];
  links: TrophicLink[];
  neuralBridges: NeuralBridge[];
  history: TelemetrySnapshot[];
  latest: TelemetrySnapshot;
  witnessTimer: number;
}

export type SyncStatus = 'local' | 'synced' | 'modified' | 'error';

export interface LiferayRatchetParams {
  /** Conscious presence coefficient P */
  presenceP: number;
  /** xen-tau_k charge coupling coefficient κ */
  couplingKappa: number;
  /** Spontaneous symmetry-break angular jitter amplitude σ */
  noiseSigma: number;
  /** Irreversible radial expansion step α */
  expansionAlpha: number;
  /** Presence-modulated release threshold θ_p */
  thresholdThetaP: number;
  /** Number of asymmetrical ratchet teeth */
  toothCount: number;
  /** Couple effective presence P with live Anthrobot Dish phase coherence R */
  coupleWithDish: boolean;
}

export interface RatchetTooth {
  index: number;
  angle: number;
  charge: number;
  lastJitter: number;
  releaseFlash: number;
}

export interface EmittedLiferay {
  id: string;
  clickIndex: number;
  toothIndex: number;
  originRadius: number;
  geometricAngle: number;
  emittedAngle: number;
  jitterRad: number;
  ageSec: number;
  intensity: number;
}

export interface RatchetRing {
  radius: number;
  clickIndex: number;
  angle: number;
}

export interface RatchetTelemetryPoint {
  timeSec: number;
  radiusR: number;
  totalCharge: number;
  thresholdThetaP: number;
  clicks: number;
}

export interface LiferayRatchetState {
  timeSec: number;
  radiusR: number;
  initialRadius: number;
  wheelAngle: number;
  clicks: number;
  totalCharge: number;
  heavisideActive: boolean;
  lastReleaseJitterRad: number;
  effectivePresenceP: number;
  teeth: RatchetTooth[];
  rays: EmittedLiferay[];
  rings: RatchetRing[];
  history: RatchetTelemetryPoint[];
}

export interface RatchetSummaryMetrics {
  radiusR: number;
  clicks: number;
  totalCharge: number;
  effectivePresenceP: number;
  lastReleaseJitterRad: number;
  elapsedSec: number;
}

export interface SavedFieldNote {
  id: string;
  externalReferenceCode: string;
  createdAt: string;
  title: string;
  observation: string;
  thumbnailDataUrl: string;
  params: SimulationParams;
  metrics: TelemetrySnapshot;
  ratchetSummary?: RatchetSummaryMetrics;
  syncStatus: SyncStatus;
  liferayId?: string | number;
  lastSyncedAt?: string;
  syncError?: string;
}

export interface SavedSimulation {
  id: string;
  externalReferenceCode: string;
  kind: 'liferay-ratchet' | 'dish';
  createdAt: string;
  title: string;
  summaryNote: string;
  thumbnailDataUrl?: string;
  ratchetParams?: LiferayRatchetParams;
  ratchetMetrics?: RatchetSummaryMetrics;
  dishParams?: SimulationParams;
  dishMetrics?: TelemetrySnapshot;
  syncStatus: SyncStatus;
  liferayId?: string | number;
  lastSyncedAt?: string;
  syncError?: string;
}

export interface LiferayBindingStatus {
  configured: boolean;
  baseUrl: string | null;
  authMode: 'oauth2' | 'bearer' | 'basic';
  hasCredentials: boolean;
  endpoints: {
    fieldNotes: string;
    simulations: string;
  };
  validationError: string | null;
}

export interface LiferayConnectionTestResult {
  ok: boolean;
  baseUrl?: string;
  authMode?: string;
  error?: string;
  fieldNotes?: {
    endpoint: string;
    ok: boolean;
    status: number;
    totalCount: number | null;
    error: string | null;
  };
  simulations?: {
    endpoint: string;
    ok: boolean;
    status: number;
    totalCount: number | null;
    error: string | null;
  };
}

export interface LiferaySyncItemResult {
  externalReferenceCode: string;
  ok: boolean;
  liferayId?: string | number;
  dateModified?: string;
  error?: string;
}

export interface LiferaySyncResponse {
  ok: boolean;
  error?: string;
  syncedAt?: string;
  pushResults?: {
    fieldNotes: LiferaySyncItemResult[];
    simulations: LiferaySyncItemResult[];
  };
  remote?: {
    fieldNotes: Array<Record<string, unknown>>;
    fieldNotesError: string | null;
    simulations: Array<Record<string, unknown>>;
    simulationsError: string | null;
  };
}

