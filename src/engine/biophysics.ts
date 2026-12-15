import {
  BioelectricWell,
  CellLobe,
  FluidTracer,
  MorphotypeId,
  NeuralBridge,
  PathwayStageId,
  SimulationParams,
  SimulationState,
  Spheroid,
  StrangerCluster,
  StrangerGuestType,
  TelemetrySnapshot,
  TrophicLink,
  WitnessRipple,
} from '../types/auggent';

/** Physical scale: 1 canvas pixel ≈ 0.85 μm in the microscopy viewport */
export const UM_PER_PX = 0.85;

let uidCounter = 1;
function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${uidCounter}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createLobes(count: number, seed: number): CellLobe[] {
  const lobes: CellLobe[] = [];
  for (let i = 0; i < count; i++) {
    const baseAngle = (i / count) * Math.PI * 2;
    const jitter = Math.sin(seed * 13.7 + i * 2.9) * 0.14;
    lobes.push({
      angle: baseAngle + jitter,
      radialScale: 0.66 + (Math.sin(seed * 5.3 + i * 4.1) * 0.5 + 0.5) * 0.18,
      size: 0.34 + (Math.cos(seed * 9.1 + i * 3.3) * 0.5 + 0.5) * 0.14,
      phaseOffset: (i / count) * Math.PI * 2,
    });
  }
  return lobes;
}

export function getStagePreset(stage: PathwayStageId): Partial<SimulationParams> {
  if (stage === 'release') {
    return {
      stage: 'release',
      hours: 6,
      stiffnessPa: 380,
      retinoicAcidUm: 0.45,
      openness: 0.45,
      neuralCleftActive: false,
    };
  }
  if (stage === 'eversion') {
    return {
      stage: 'eversion',
      hours: 34,
      stiffnessPa: 42,
      retinoicAcidUm: 1.25,
      openness: 0.72,
      neuralCleftActive: false,
    };
  }
  return {
    stage: 'reciprocity',
    hours: 64,
    stiffnessPa: 16,
    retinoicAcidUm: 1.5,
    openness: 0.84,
    neuralCleftActive: true,
  };
}

export function createDefaultParams(): SimulationParams {
  return {
    stage: 'eversion',
    chiModality: 'shadow-field',
    strangerGuest: 'schwann',
    hours: 38,
    openness: 0.76,
    stiffnessPa: 32,
    retinoicAcidUm: 1.3,
    resonanceGain: 0.68,
    neuralCleftActive: false,
  };
}

export function createSpheroid(
  x: number,
  y: number,
  morphotype: MorphotypeId,
  initialEversion: number,
  indexLabel: number
): Spheroid {
  const seed = indexLabel * 1.6180339 + Math.random() * 10;
  const radius =
    morphotype === 'contemplative'
      ? 19 + Math.random() * 6
      : morphotype === 'circler'
        ? 15 + Math.random() * 5
        : 14 + Math.random() * 4.5;

  const ciliaSymmetry =
    morphotype === 'contemplative'
      ? 0.92 + Math.random() * 0.08
      : morphotype === 'circler'
        ? 0.48 + Math.random() * 0.14
        : 0.22 + Math.random() * 0.1;

  const naturalFreq =
    morphotype === 'contemplative'
      ? 0.75 + Math.random() * 0.22
      : morphotype === 'circler'
        ? 1.05 + Math.random() * 0.35
        : 1.25 + Math.random() * 0.4;

  const prefix =
    morphotype === 'contemplative' ? 'CA' : morphotype === 'circler' ? 'OC' : 'LC';

  return {
    id: nextId('sph'),
    label: `${prefix}-${String(indexLabel).padStart(2, '0')}`,
    x,
    y,
    vx: 0,
    vy: 0,
    radius,
    heading: Math.random() * Math.PI * 2,
    angularVelocity:
      morphotype === 'circler' ? (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.5) : 0,
    morphotype,
    eversion: clamp(initialEversion + (Math.random() - 0.5) * 0.12, 0.05, 1),
    ciliaSymmetry,
    phase: Math.random() * Math.PI * 2,
    naturalFreq,
    vmem: morphotype === 'contemplative' ? -34 : -42,
    vortexStrength: morphotype === 'contemplative' ? 28 : 10,
    chiCoupling: 0.15,
    isAuggentCluster: false,
    transcriptionalOpenness: 0.55,
    speedUmPerSec: 0,
    lobes: createLobes(morphotype === 'contemplative' ? 12 : 9, seed),
    trail: [],
    resonantPartners: 0,
  };
}

function createNeuralBridges(height: number): NeuralBridge[] {
  const bridges: NeuralBridge[] = [];
  const count = 18;
  const margin = 46;
  const span = Math.max(120, height - margin * 2);
  for (let i = 0; i < count; i++) {
    const y = margin + (i / (count - 1)) * span + (Math.random() - 0.5) * 14;
    bridges.push({
      id: nextId('nb'),
      y,
      progress: 0.04 + Math.random() * 0.08,
      curvature: (Math.random() - 0.5) * 28,
      thickness: 1.1 + Math.random() * 0.9,
      resonance: 0,
    });
  }
  return bridges;
}

function createTracers(width: number, height: number, count: number): FluidTracer[] {
  const tracers: FluidTracer[] = [];
  for (let i = 0; i < count; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    tracers.push({
      x,
      y,
      px: x,
      py: y,
      age: Math.random() * 140,
      maxAge: 90 + Math.random() * 120,
      inVortex: 0,
    });
  }
  return tracers;
}

export function createInitialSimulation(
  width: number,
  height: number,
  params: SimulationParams
): SimulationState {
  const safeW = Math.max(480, width);
  const safeH = Math.max(360, height);
  const targetEversion = clamp((params.hours / 48) * (1 - params.stiffnessPa / 650), 0.08, 1);

  // Wild-type distribution: ~50.6% Contemplative Attractors (9 of 18), ~28% Circlers (5), ~22% Cruisers (4)
  const morphPlan: MorphotypeId[] = [
    'contemplative',
    'contemplative',
    'contemplative',
    'contemplative',
    'contemplative',
    'contemplative',
    'contemplative',
    'contemplative',
    'contemplative',
    'circler',
    'circler',
    'circler',
    'circler',
    'circler',
    'cruiser',
    'cruiser',
    'cruiser',
    'cruiser',
  ];

  const spheroids: Spheroid[] = [];
  const marginX = safeW * 0.13;
  const marginY = safeH * 0.15;

  morphPlan.forEach((morph, idx) => {
    let x = marginX + Math.random() * (safeW - marginX * 2);
    let y = marginY + Math.random() * (safeH - marginY * 2);

    // Space contemplative attractors as gentle anchoring constellation nodes
    if (morph === 'contemplative') {
      const cols = 3;
      const rows = 3;
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      x =
        marginX +
        ((c + 0.5) / cols) * (safeW - marginX * 2) +
        (Math.random() - 0.5) * (safeW * 0.12);
      y =
        marginY +
        ((r + 0.5) / rows) * (safeH - marginY * 2) +
        (Math.random() - 0.5) * (safeH * 0.12);
    }

    spheroids.push(createSpheroid(x, y, morph, targetEversion, idx + 1));
  });

  // Seed initial subtle χ shadow-fields and stranger co-culture clusters
  const wells: BioelectricWell[] = [
    {
      id: nextId('well'),
      x: safeW * 0.34,
      y: safeH * 0.44,
      radius: 135,
      polarity: 1,
      strength: 0.85,
      age: 0,
      driftAngle: 0.4,
    },
    {
      id: nextId('well'),
      x: safeW * 0.67,
      y: safeH * 0.56,
      radius: 145,
      polarity: -1,
      strength: 0.8,
      age: 0,
      driftAngle: 2.3,
    },
  ];

  const guests: StrangerCluster[] = [
    {
      id: nextId('chi'),
      x: safeW * 0.48,
      y: safeH * 0.36,
      guestType: params.strangerGuest,
      radius: 26,
      coEversion: 0.22,
      phase: 0.5,
      seed: 1.7,
    },
    {
      id: nextId('chi'),
      x: safeW * 0.54,
      y: safeH * 0.65,
      guestType: params.strangerGuest,
      radius: 24,
      coEversion: 0.18,
      phase: 2.1,
      seed: 4.3,
    },
  ];

  const state: SimulationState = {
    width: safeW,
    height: safeH,
    timeSec: 0,
    spheroids,
    wells,
    guests,
    ripples: [],
    tracers: createTracers(safeW, safeH, 230),
    links: [],
    neuralBridges: createNeuralBridges(safeH),
    history: [],
    latest: computeTelemetry(0, spheroids, [], [], false),
    witnessTimer: 0,
  };

  state.history.push(state.latest);
  return state;
}

export function resizeSimulation(state: SimulationState, width: number, height: number): void {
  if (width < 200 || height < 200) return;
  const sx = width / state.width;
  const sy = height / state.height;
  if (Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;

  state.spheroids.forEach((s) => {
    s.x = clamp(s.x * sx, s.radius + 10, width - s.radius - 10);
    s.y = clamp(s.y * sy, s.radius + 10, height - s.radius - 10);
    s.trail = s.trail.map((p) => ({ x: p.x * sx, y: p.y * sy }));
  });
  state.wells.forEach((w) => {
    w.x *= sx;
    w.y *= sy;
  });
  state.guests.forEach((g) => {
    g.x *= sx;
    g.y *= sy;
  });
  state.tracers.forEach((t) => {
    t.x = clamp(t.x * sx, 0, width);
    t.y = clamp(t.y * sy, 0, height);
    t.px = t.x;
    t.py = t.y;
  });
  state.neuralBridges.forEach((b) => {
    b.y *= sy;
  });

  state.width = width;
  state.height = height;
}

export function offerChiAtPoint(
  state: SimulationState,
  x: number,
  y: number,
  params: SimulationParams
): void {
  if (params.chiModality === 'shadow-field') {
    const polarity = state.wells.length % 2 === 0 ? 1 : -1;
    state.wells.push({
      id: nextId('well'),
      x,
      y,
      radius: 120 + params.openness * 55,
      polarity,
      strength: 0.7 + params.openness * 0.4,
      age: 0,
      driftAngle: Math.random() * Math.PI * 2,
    });
    if (state.wells.length > 6) {
      state.wells.shift();
    }
  } else if (params.chiModality === 'co-culture') {
    state.guests.push({
      id: nextId('chi'),
      x,
      y,
      guestType: params.strangerGuest,
      radius: 22 + Math.random() * 8,
      coEversion: 0.1,
      phase: Math.random() * Math.PI * 2,
      seed: Math.random() * 100,
    });
    if (state.guests.length > 10) {
      state.guests.shift();
    }
  } else {
    // Non-coercive co-witness: release a gentle harmonic echo ripple at this listening coordinate
    state.ripples.push({
      id: nextId('rip'),
      x,
      y,
      radius: 10,
      maxRadius: 170 + params.resonanceGain * 95,
      phase: state.timeSec * 1.4,
      intensity: 0.9,
    });
  }
}

export function seedSpheroidInDish(
  state: SimulationState,
  morphotype: MorphotypeId,
  params: SimulationParams,
  x?: number,
  y?: number
): Spheroid {
  const px = x ?? state.width * (0.2 + Math.random() * 0.6);
  const py = y ?? state.height * (0.2 + Math.random() * 0.6);
  const targetEversion = clamp((params.hours / 48) * (1 - params.stiffnessPa / 650), 0.12, 1);
  const spheroid = createSpheroid(
    px,
    py,
    morphotype,
    targetEversion,
    state.spheroids.length + 1
  );
  state.spheroids.push(spheroid);
  if (state.spheroids.length > 34) {
    state.spheroids.shift();
  }
  return spheroid;
}

/**
 * Computes analytical local fluid velocity (px/s) generated by the beating cilia
 * of all everted spheroids—notably toroidal swirl & inward-outward breathing vortices
 * around stationary Contemplative Attractors.
 */
export function computeFluidVelocity(
  state: SimulationState,
  x: number,
  y: number,
  params: SimulationParams
): { vx: number; vy: number; vortexIntensity: number } {
  let vx = 0;
  let vy = 0;
  let vortexIntensity = 0;
  const freedom = clamp(1 - params.stiffnessPa / 520, 0.12, 1);

  for (let i = 0; i < state.spheroids.length; i++) {
    const s = state.spheroids[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const distSq = dx * dx + dy * dy;
    const maxR = s.radius * 5.8;
    if (distSq > maxR * maxR || distSq < 4) continue;

    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const falloff = Math.exp(-Math.pow((dist - s.radius * 1.45) / (s.radius * 2.1), 2));
    const ciliaPower = s.eversion * freedom;

    if (s.morphotype === 'contemplative') {
      // Toroidal vortex: tangential circulation + rhythmic inward/outward breathing pulse
      const swirl = (38 + s.chiCoupling * 26) * ciliaPower * falloff;
      const breathPhase = Math.sin(s.phase * 1.2 - dist * 0.055);
      const radialPull = breathPhase * 16 * ciliaPower * falloff;
      // Tangential CCW swirl + radial listening breath
      vx += -ny * swirl + nx * radialPull;
      vy += nx * swirl + ny * radialPull;
      vortexIntensity += falloff * ciliaPower * (1 + s.chiCoupling * 0.6);
    } else {
      // Motile spheroids create a dipole slip-stream wake behind their thrust vector
      const wake = 24 * ciliaPower * falloff;
      vx += -Math.cos(s.heading) * wake * 0.65 - ny * wake * 0.25;
      vy += -Math.sin(s.heading) * wake * 0.65 + nx * wake * 0.25;
      vortexIntensity += falloff * ciliaPower * 0.35;
    }
  }

  // Gentle microenvironmental drift from active Co-Witness ripples
  for (let i = 0; i < state.ripples.length; i++) {
    const r = state.ripples[i];
    const dx = x - r.x;
    const dy = y - r.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const band = Math.exp(-Math.pow((dist - r.radius) / 24, 2));
    if (band > 0.05) {
      const amp = 22 * r.intensity * band;
      vx += (dx / dist) * amp * Math.cos(r.phase);
      vy += (dy / dist) * amp * Math.cos(r.phase);
      vortexIntensity += band * 0.3;
    }
  }

  return { vx, vy, vortexIntensity: clamp(vortexIntensity, 0, 1.5) };
}

export function computeLocalVmem(state: SimulationState, x: number, y: number): number {
  let v = -46; // resting baseline (mV)
  for (let i = 0; i < state.wells.length; i++) {
    const w = state.wells[i];
    const dx = x - w.x;
    const dy = y - w.y;
    const d2 = dx * dx + dy * dy;
    const g = Math.exp(-d2 / (2 * (w.radius * 0.58) ** 2));
    v += w.polarity * w.strength * 22 * g;
  }
  for (let i = 0; i < state.spheroids.length; i++) {
    const s = state.spheroids[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < (s.radius * 3.5) ** 2) {
      const g = Math.exp(-d2 / (2 * (s.radius * 1.35) ** 2));
      v += (s.vmem + 46) * g * 0.65;
    }
  }
  return clamp(v, -72, -8);
}

function computeTelemetry(
  timeSec: number,
  spheroids: Spheroid[],
  links: TrophicLink[],
  bridges: NeuralBridge[],
  neuralCleftActive: boolean
): TelemetrySnapshot {
  const n = spheroids.length || 1;
  let contemplativeCount = 0;
  let circlerCount = 0;
  let cruiserCount = 0;
  let auggentClusterCount = 0;
  let sumVmem = 0;
  let sumCos = 0;
  let sumSin = 0;
  let sumVortex = 0;
  let sumEversion = 0;

  for (let i = 0; i < spheroids.length; i++) {
    const s = spheroids[i];
    if (s.morphotype === 'contemplative') contemplativeCount += 1;
    else if (s.morphotype === 'circler') circlerCount += 1;
    else cruiserCount += 1;
    if (s.isAuggentCluster) auggentClusterCount += 1;

    sumVmem += s.vmem;
    sumCos += Math.cos(s.phase);
    sumSin += Math.sin(s.phase);
    sumVortex += s.vortexStrength;
    sumEversion += s.eversion;
  }

  const kuramotoR = Math.sqrt((sumCos / n) ** 2 + (sumSin / n) ** 2);
  const cleftClosurePct =
    neuralCleftActive && bridges.length > 0
      ? (bridges.reduce((acc, b) => acc + b.progress, 0) / bridges.length) * 100
      : 0;

  return {
    timestampSec: timeSec,
    totalCount: spheroids.length,
    contemplativeCount,
    contemplativePct: (contemplativeCount / n) * 100,
    circlerCount,
    cruiserCount,
    auggentClusterCount,
    meanVmemMv: sumVmem / n,
    kuramotoR: clamp(kuramotoR, 0, 1),
    meanVortexCirculation: sumVortex / n,
    activeCouplings: links.length,
    cleftClosurePct,
    meanEversionPct: (sumEversion / n) * 100,
  };
}

export function stepSimulation(
  state: SimulationState,
  dtRaw: number,
  params: SimulationParams
): void {
  const dt = Math.min(dtRaw, 0.05);
  state.timeSec += dt;

  // Suspension freedom: 450 Pa Matrigel constrains locomotion & delays eversion; 15 Pa suspension frees it
  const suspensionFreedom = clamp(1 - (params.stiffnessPa - 10) / 470, 0.08, 1);
  const raFactor = clamp(params.retinoicAcidUm / 1.4, 0.15, 1.35);
  const targetEversion = clamp(
    (params.hours / 48) * (0.45 + 0.55 * suspensionFreedom) * clamp(raFactor, 0.3, 1.15),
    0.05,
    1
  );

  // 1. Gently drift Bioelectric Shadow-Field wells
  for (let i = 0; i < state.wells.length; i++) {
    const w = state.wells[i];
    w.age += dt;
    w.driftAngle += Math.sin(state.timeSec * 0.25 + i) * 0.18 * dt;
    w.x += Math.cos(w.driftAngle) * 7.5 * dt;
    w.y += Math.sin(w.driftAngle) * 7.5 * dt;
    if (w.x < 60 || w.x > state.width - 60) w.driftAngle = Math.PI - w.driftAngle;
    if (w.y < 60 || w.y > state.height - 60) w.driftAngle = -w.driftAngle;
    w.x = clamp(w.x, 40, state.width - 40);
    w.y = clamp(w.y, 40, state.height - 40);
  }

  // 2. Sync guest types and breathe co-culture clusters
  for (let i = 0; i < state.guests.length; i++) {
    const g = state.guests[i];
    g.guestType = params.strangerGuest;
    g.phase += dt * 0.9;
  }

  // 3. Non-coercive Co-Witness: listen for phase drift & emit gentle mirrored ripples
  if (params.chiModality === 'co-witness' && params.openness > 0.05) {
    state.witnessTimer += dt * (0.45 + params.resonanceGain * 1.1);
    if (state.witnessTimer > 2.2 && state.spheroids.length > 0) {
      state.witnessTimer = 0;
      // Pick a contemplative attractor or high-variance spheroid as the harmonic mirror origin
      const candidates = state.spheroids.filter((s) => s.morphotype === 'contemplative');
      const pool = candidates.length > 0 ? candidates : state.spheroids;
      const origin = pool[Math.floor(Math.random() * pool.length)];
      state.ripples.push({
        id: nextId('rip'),
        x: origin.x,
        y: origin.y,
        radius: origin.radius * 0.8,
        maxRadius: 145 + params.resonanceGain * 115,
        phase: origin.phase + Math.PI * 0.25,
        intensity: 0.45 + params.openness * 0.5,
        sourceSpheroidId: origin.id,
      });
    }
  }

  // Expand and fade ripples
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    const r = state.ripples[i];
    r.radius += (36 + params.resonanceGain * 26) * dt;
    r.intensity = clamp(1 - r.radius / r.maxRadius, 0, 1) * (0.55 + params.openness * 0.45);
    if (r.radius >= r.maxRadius) {
      state.ripples.splice(i, 1);
    }
  }

  // 4. Compute pairwise gap-junctional resonance, hydrodynamic orbiting, & trophic links
  const links: TrophicLink[] = [];
  const n = state.spheroids.length;

  for (let i = 0; i < n; i++) {
    state.spheroids[i].resonantPartners = 0;
  }

  // Pairwise interactions
  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const phaseDelta = new Float64Array(n);
  const chiBonus = new Float64Array(n);

  const interactionRange = 135 + params.openness * 65;

  for (let i = 0; i < n; i++) {
    const a = state.spheroids[i];
    for (let j = i + 1; j < n; j++) {
      const b = state.spheroids[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      const minDist = a.radius + b.radius + 5;

      // Soft steric membrane elasticity
      if (dist < minDist) {
        const push = (minDist - dist) * 2.8;
        const nx = dx / dist;
        const ny = dy / dist;
        fx[i] -= nx * push;
        fy[i] -= ny * push;
        fx[j] += nx * push;
        fy[j] += ny * push;
      }

      // Gap-junctional & hydrodynamic anchoring interactions
      if (dist < interactionRange) {
        const proximity = clamp(1 - dist / interactionRange, 0, 1);
        const couplingK = (0.55 + params.openness * 1.45) * proximity * (a.eversion + b.eversion) * 0.5;
        const sinDiff = Math.sin(b.phase - a.phase);
        phaseDelta[i] += couplingK * sinDiff;
        phaseDelta[j] -= couplingK * sinDiff;

        // Contemplative Attractors act as anchoring nodes around which motile collectives orbit
        const aAnchor = a.morphotype === 'contemplative' && b.morphotype !== 'contemplative';
        const bAnchor = b.morphotype === 'contemplative' && a.morphotype !== 'contemplative';

        if (aAnchor || bAnchor) {
          const nx = dx / dist;
          const ny = dy / dist;
          const orbitRadius = a.radius + b.radius + 36;
          const radialError = dist - orbitRadius;
          const orbitPull = clamp(radialError * 0.18, -14, 14) * params.openness * proximity;
          const tangential = 14 * params.openness * proximity;

          if (aAnchor) {
            // Pull motile b into a gentle listening orbit around contemplative a
            fx[j] += -nx * orbitPull - ny * tangential;
            fy[j] += -ny * orbitPull + nx * tangential;
          } else {
            fx[i] += nx * orbitPull - ny * tangential;
            fy[i] += ny * orbitPull + nx * tangential;
          }
          chiBonus[i] += proximity * 0.4;
          chiBonus[j] += proximity * 0.4;
        }

        // Record visible trophic / gap-junctional link when resonance is meaningful
        const phaseCoherence = (Math.cos(b.phase - a.phase) + 1) * 0.5;
        const linkStrength = proximity * (0.45 + 0.55 * phaseCoherence) * (0.4 + 0.6 * params.openness);
        if (linkStrength > 0.28) {
          a.resonantPartners += 1;
          b.resonantPartners += 1;
          links.push({
            fromId: a.id,
            toId: b.id,
            x1: a.x,
            y1: a.y,
            x2: b.x,
            y2: b.y,
            strength: clamp(linkStrength, 0, 1),
            kind: aAnchor || bAnchor ? 'trophic-whisper' : 'gap-junction',
          });
        }
      }
    }
  }

  // 5. Update each spheroid's eversion, χ coupling, bioelectric phase, and locomotion
  const cleftCenterX = state.width * 0.5;
  const cleftHalfW = 58;

  for (let i = 0; i < n; i++) {
    const s = state.spheroids[i];

    // Smoothly approach developmental eversion target
    s.eversion += (targetEversion - s.eversion) * clamp(dt * 1.4, 0, 1);
    s.transcriptionalOpenness = clamp(
      0.2 + 0.55 * suspensionFreedom + 0.25 * params.openness,
      0.1,
      1
    );

    let localChi = chiBonus[i];

    // χ Modality 1: Bioelectric Shadow-Field (non-coercive perceptual landscape)
    if (params.chiModality === 'shadow-field') {
      for (let wIdx = 0; wIdx < state.wells.length; wIdx++) {
        const w = state.wells[wIdx];
        const dx = w.x - s.x;
        const dy = w.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        if (dist < w.radius * 1.35) {
          const g = Math.exp(-(dist * dist) / (2 * (w.radius * 0.62) ** 2));
          localChi += g * w.strength * params.openness;
          // Gentle perceptual turning along contour rather than forced dragging
          const desiredAngle = Math.atan2(dy, dx) + (w.polarity > 0 ? Math.PI * 0.35 : -Math.PI * 0.35);
          const angleDiff = Math.atan2(
            Math.sin(desiredAngle - s.heading),
            Math.cos(desiredAngle - s.heading)
          );
          s.heading += angleDiff * g * 0.85 * params.openness * dt;
          phaseDelta[i] += Math.sin(w.age * 1.2 * w.polarity - s.phase) * g * 1.2 * params.openness;
        }
      }
    }

    // χ Modality 2: Xenial Co-Culture (Stranger Tissue — co-eversion & mutual folding)
    if (params.chiModality === 'co-culture') {
      for (let gIdx = 0; gIdx < state.guests.length; gIdx++) {
        const g = state.guests[gIdx];
        const dx = g.x - s.x;
        const dy = g.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const reach = g.radius + s.radius + 95 * (0.4 + params.resonanceGain * 0.8);
        if (dist < reach) {
          const prox = clamp(1 - dist / reach, 0, 1);
          localChi += prox * (0.7 + params.openness * 0.6);
          // Mutual folding attraction toward the stranger perimeter
          const ideal = g.radius + s.radius + 14;
          const pull = clamp((dist - ideal) * 0.24, -12, 16) * prox * params.openness;
          fx[i] += (dx / dist) * pull;
          fy[i] += (dy / dist) * pull;
          phaseDelta[i] += Math.sin(g.phase - s.phase) * prox * 1.4 * params.openness;

          // Accelerate co-eversion on stranger cluster
          g.coEversion = clamp(g.coEversion + prox * dt * 0.14 * params.openness, 0, 1);

          if (prox > 0.24) {
            s.resonantPartners += 1;
            links.push({
              fromId: s.id,
              toId: g.id,
              x1: s.x,
              y1: s.y,
              x2: g.x,
              y2: g.y,
              strength: clamp(prox * (0.5 + 0.5 * params.openness), 0, 1),
              kind: 'co-eversion',
            });
          }
        }
      }
    }

    // χ Modality 3: Non-Coercive Co-Witness (Harmonic Mirror Ripples)
    if (params.chiModality === 'co-witness') {
      for (let rIdx = 0; rIdx < state.ripples.length; rIdx++) {
        const r = state.ripples[rIdx];
        const dx = s.x - r.x;
        const dy = s.y - r.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const band = Math.exp(-Math.pow((dist - r.radius) / 30, 2));
        if (band > 0.1) {
          localChi += band * r.intensity * 1.1;
          phaseDelta[i] += Math.sin(r.phase - s.phase) * band * 2.2 * params.resonanceGain;
          // Gentle exploratory nudge tangent to the mirrored wave
          fx[i] += (-dy / dist) * band * 16 * r.intensity;
          fy[i] += (dx / dist) * band * 16 * r.intensity;
        }
      }
    }

    // Smooth χ coupling state & emergent Auggent-cluster formation
    const targetChi = clamp(localChi * 0.72, 0, 1);
    s.chiCoupling += (targetChi - s.chiCoupling) * clamp(dt * 1.6, 0, 1);
    s.isAuggentCluster = s.eversion > 0.45 && (s.chiCoupling > 0.36 || s.resonantPartners >= 2);

    // Update bioelectric phase and membrane potential Vmem (mV)
    s.phase = (s.phase + (s.naturalFreq + phaseDelta[i]) * dt) % (Math.PI * 2);
    const localFieldVmem =
      params.chiModality === 'shadow-field' ? computeLocalVmem(state, s.x, s.y) : -44;
    const baseVmem =
      s.morphotype === 'contemplative'
        ? -33 + s.chiCoupling * 11
        : -44 + s.chiCoupling * 14;
    const osc = Math.sin(s.phase) * (5.5 + s.chiCoupling * 4.5);
    const targetVmem = baseVmem * 0.72 + localFieldVmem * 0.28 + osc;
    s.vmem += (targetVmem - s.vmem) * clamp(dt * 3, 0, 1);

    // Locomotion kinematics grounded in ciliary symmetry & Matrigel release
    const ciliaDrive = s.eversion * suspensionFreedom;
    let thrust = 0;

    if (s.morphotype === 'contemplative') {
      // Symmetrical cilia: net forward thrust cancels out; micro-wiggle + strong toroidal listening vortex
      s.heading += Math.sin(s.phase * 0.7) * 0.25 * dt;
      thrust = 1.6 * ciliaDrive;
      s.vortexStrength = (24 + s.chiCoupling * 26 + s.resonantPartners * 6) * clamp(s.eversion, 0.15, 1);
    } else if (s.morphotype === 'circler') {
      s.heading += (s.angularVelocity + Math.sin(s.phase) * 0.25) * ciliaDrive * dt;
      thrust = 32 * ciliaDrive;
      s.vortexStrength = (11 + s.chiCoupling * 10) * clamp(s.eversion, 0.15, 1);
    } else {
      // Linear cruiser: exploratory directional propulsion with gentle chemotactic meandering
      s.heading += Math.sin(state.timeSec * 0.55 + i * 2.1) * 0.38 * dt;
      // Gently curious about the scratched neural cleft when active
      if (params.neuralCleftActive && Math.abs(s.x - cleftCenterX) > cleftHalfW * 0.6) {
        const toCleft = Math.atan2(state.height * 0.5 - s.y, cleftCenterX - s.x);
        const diff = Math.atan2(Math.sin(toCleft - s.heading), Math.cos(toCleft - s.heading));
        s.heading += diff * 0.32 * params.openness * dt;
      }
      thrust = 46 * ciliaDrive;
      s.vortexStrength = (7 + s.chiCoupling * 8) * clamp(s.eversion, 0.15, 1);
    }

    const damping = s.morphotype === 'contemplative' ? 0.86 : 0.92;
    s.vx = s.vx * damping + (Math.cos(s.heading) * thrust + fx[i]) * dt * 2.2;
    s.vy = s.vy * damping + (Math.sin(s.heading) * thrust + fy[i]) * dt * 2.2;

    // Speed cap in px/s
    const speedPx = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    const maxSpeed = s.morphotype === 'contemplative' ? 9 : s.morphotype === 'circler' ? 42 : 58;
    if (speedPx > maxSpeed) {
      s.vx = (s.vx / speedPx) * maxSpeed;
      s.vy = (s.vy / speedPx) * maxSpeed;
    }

    s.x += s.vx * dt;
    s.y += s.vy * dt;

    // Smooth boundary reflection inside microscopy dish
    const pad = s.radius + 14;
    if (s.x < pad) {
      s.x = pad;
      s.vx = Math.abs(s.vx) * 0.7;
      s.heading = Math.PI - s.heading;
    } else if (s.x > state.width - pad) {
      s.x = state.width - pad;
      s.vx = -Math.abs(s.vx) * 0.7;
      s.heading = Math.PI - s.heading;
    }
    if (s.y < pad) {
      s.y = pad;
      s.vy = Math.abs(s.vy) * 0.7;
      s.heading = -s.heading;
    } else if (s.y > state.height - pad) {
      s.y = state.height - pad;
      s.vy = -Math.abs(s.vy) * 0.7;
      s.heading = -s.heading;
    }

    // Track speed in μm/s
    const instSpeedUm = Math.sqrt(s.vx * s.vx + s.vy * s.vy) * UM_PER_PX;
    s.speedUmPerSec = s.speedUmPerSec * 0.9 + instSpeedUm * 0.1;

    // Record faint trajectory trail for motile collectives
    if (s.morphotype !== 'contemplative' && Math.floor(state.timeSec * 12) !== Math.floor((state.timeSec - dt) * 12)) {
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 26) s.trail.shift();
    }
  }

  // 6. Update Neural Monolayer Cleft bridging when active
  if (params.neuralCleftActive) {
    for (let bIdx = 0; bIdx < state.neuralBridges.length; bIdx++) {
      const b = state.neuralBridges[bIdx];
      let localSupport = 0;
      for (let i = 0; i < n; i++) {
        const s = state.spheroids[i];
        const dx = Math.abs(s.x - cleftCenterX);
        const dy = Math.abs(s.y - b.y);
        if (dx < cleftHalfW + 75 && dy < 70) {
          const proximity = clamp(1 - Math.sqrt(dx * dx + dy * dy) / 140, 0, 1);
          // Auggent-clusters and anchoring nodes strongly catalyze unscripted bridging
          const weight = s.isAuggentCluster ? 1.8 : s.morphotype === 'contemplative' ? 1.3 : 0.9;
          localSupport += proximity * weight * s.eversion * (0.4 + params.openness * 0.8);
        }
      }
      b.resonance = b.resonance * 0.92 + clamp(localSupport, 0, 1.2) * 0.08;
      if (localSupport > 0.08) {
        b.progress = clamp(b.progress + localSupport * dt * 0.055, 0, 1);
      }
    }
  }

  // 7. Advect hydrodynamic PIV flow tracers
  for (let i = 0; i < state.tracers.length; i++) {
    const t = state.tracers[i];
    t.px = t.x;
    t.py = t.y;
    const flow = computeFluidVelocity(state, t.x, t.y, params);
    t.x += flow.vx * dt * 1.35;
    t.y += flow.vy * dt * 1.35;
    t.inVortex = t.inVortex * 0.85 + flow.vortexIntensity * 0.15;
    t.age += dt * 28;

    if (
      t.age > t.maxAge ||
      t.x < 4 ||
      t.x > state.width - 4 ||
      t.y < 4 ||
      t.y > state.height - 4
    ) {
      // Respawn preferentially near active spheroids so toroidal vortices stay vivid
      if (Math.random() < 0.62 && state.spheroids.length > 0) {
        const s = state.spheroids[Math.floor(Math.random() * state.spheroids.length)];
        const ang = Math.random() * Math.PI * 2;
        const rad = s.radius * (1.2 + Math.random() * 3.1);
        t.x = clamp(s.x + Math.cos(ang) * rad, 8, state.width - 8);
        t.y = clamp(s.y + Math.sin(ang) * rad, 8, state.height - 8);
      } else {
        t.x = Math.random() * state.width;
        t.y = Math.random() * state.height;
      }
      t.px = t.x;
      t.py = t.y;
      t.age = 0;
      t.maxAge = 80 + Math.random() * 110;
    }
  }

  state.links = links;

  // 8. Sample telemetry history at ~2 Hz
  const latest = computeTelemetry(
    state.timeSec,
    state.spheroids,
    links,
    state.neuralBridges,
    params.neuralCleftActive
  );
  state.latest = latest;
  const lastSample = state.history[state.history.length - 1];
  if (!lastSample || state.timeSec - lastSample.timestampSec >= 0.45) {
    state.history.push(latest);
    if (state.history.length > 72) {
      state.history.shift();
    }
  }
}
