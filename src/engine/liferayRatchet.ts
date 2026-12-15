import {
  EmittedLiferay,
  LiferayRatchetParams,
  LiferayRatchetState,
  RatchetTooth,
} from '../types/auggent';

let rayCounter = 1;

function gaussianNoise(): number {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function createDefaultRatchetParams(): LiferayRatchetParams {
  return {
    presenceP: 0.72,
    couplingKappa: 0.85,
    noiseSigma: 0.34,
    expansionAlpha: 4.5,
    thresholdThetaP: 7.5,
    toothCount: 12,
    coupleWithDish: true,
  };
}

function buildTeeth(count: number): RatchetTooth[] {
  const teeth: RatchetTooth[] = [];
  for (let i = 0; i < count; i++) {
    teeth.push({
      index: i,
      angle: (i / count) * Math.PI * 2 - Math.PI / 2,
      charge: Math.random() * 0.25,
      lastJitter: 0,
      releaseFlash: 0,
    });
  }
  return teeth;
}

export function createInitialRatchetState(
  params: LiferayRatchetParams
): LiferayRatchetState {
  const initialRadius = 46;
  return {
    timeSec: 0,
    radiusR: initialRadius,
    initialRadius,
    wheelAngle: 0,
    clicks: 0,
    totalCharge: 0,
    heavisideActive: false,
    lastReleaseJitterRad: 0,
    effectivePresenceP: params.presenceP,
    teeth: buildTeeth(params.toothCount),
    rays: [],
    rings: [{ radius: initialRadius, clickIndex: 0, angle: -Math.PI / 2 }],
    history: [
      {
        timeSec: 0,
        radiusR: initialRadius,
        totalCharge: 0,
        thresholdThetaP: params.thresholdThetaP,
        clicks: 0,
      },
    ],
  };
}

export function syncToothCount(
  state: LiferayRatchetState,
  toothCount: number
): void {
  if (state.teeth.length === toothCount) return;
  const oldAvg =
    state.teeth.length > 0
      ? state.teeth.reduce((acc, t) => acc + t.charge, 0) / state.teeth.length
      : 0.1;
  state.teeth = buildTeeth(toothCount).map((t) => ({
    ...t,
    charge: Math.max(0, oldAvg + (Math.random() - 0.5) * 0.08),
  }));
}

/**
 * Triggers a conscious release click:
 *  - Irreversibly expands R by α  (R never decreases)
 *  - Emits an asymmetrical ray with spontaneous symmetry-break angular jitter σξ_i(t)
 */
export function triggerRatchetRelease(
  state: LiferayRatchetState,
  params: LiferayRatchetParams,
  preferredToothIndex?: number
): EmittedLiferay {
  let targetTooth = state.teeth[0];
  if (
    preferredToothIndex !== undefined &&
    preferredToothIndex >= 0 &&
    preferredToothIndex < state.teeth.length
  ) {
    targetTooth = state.teeth[preferredToothIndex];
  } else {
    for (let i = 1; i < state.teeth.length; i++) {
      if (state.teeth[i].charge > targetTooth.charge) {
        targetTooth = state.teeth[i];
      }
    }
  }

  const xi = gaussianNoise();
  const jitterRad = params.noiseSigma * xi * 0.42;
  const geometricAngle = state.wheelAngle + targetTooth.angle;
  const emittedAngle = geometricAngle + jitterRad;

  // One-way expansion: R strictly increases by α
  state.radiusR += params.expansionAlpha;
  state.clicks += 1;
  state.heavisideActive = true;
  state.lastReleaseJitterRad = jitterRad;

  // Advance wheel asymmetrically in one direction (ratchet pawl prevents reversal)
  const stepAngle = (Math.PI * 2) / Math.max(6, state.teeth.length);
  state.wheelAngle = (state.wheelAngle + stepAngle * (0.42 + Math.abs(jitterRad) * 0.35)) % (Math.PI * 2);

  targetTooth.releaseFlash = 1;
  targetTooth.lastJitter = jitterRad;

  // Drain accumulated xen-tau_k pressure across teeth proportionally on release,
  // preserving small heterogeneous residues so the next release never repeats deterministically
  for (let i = 0; i < state.teeth.length; i++) {
    const tooth = state.teeth[i];
    if (tooth.index === targetTooth.index) {
      tooth.charge = Math.max(0, tooth.charge * 0.08);
    } else {
      tooth.charge = Math.max(0, tooth.charge * 0.24);
    }
  }

  const ray: EmittedLiferay = {
    id: `ray-${rayCounter++}`,
    clickIndex: state.clicks,
    toothIndex: targetTooth.index,
    originRadius: state.radiusR,
    geometricAngle,
    emittedAngle,
    jitterRad,
    ageSec: 0,
    intensity: 1,
  };

  state.rays.push(ray);
  if (state.rays.length > 48) {
    state.rays.shift();
  }

  state.rings.push({
    radius: state.radiusR,
    clickIndex: state.clicks,
    angle: emittedAngle,
  });
  if (state.rings.length > 36) {
    state.rings.shift();
  }

  return ray;
}

/**
 * Integrates the governing equations of The Augmented Asymmetrical Ratchet:
 *   q̇_i = κP + σξ_i(t)
 *   Ṙ   = α Θ(Σ_i q_i - θ_p)
 */
export function stepLiferayRatchet(
  state: LiferayRatchetState,
  dtRaw: number,
  params: LiferayRatchetParams,
  dishKuramotoR?: number
): void {
  const dt = Math.min(dtRaw, 0.05);
  state.timeSec += dt;
  syncToothCount(state, params.toothCount);

  // Optional live coupling with the Anthrobot ⋈ χ dish phase coherence R
  const effectiveP =
    params.coupleWithDish && typeof dishKuramotoR === 'number'
      ? Math.max(0.05, Math.min(1.6, params.presenceP * (0.65 + 0.7 * dishKuramotoR)))
      : params.presenceP;
  state.effectivePresenceP = effectiveP;

  // Presence-modulated threshold θ_p
  const activeThreshold = Math.max(1.5, params.thresholdThetaP);

  let sumCharge = 0;
  const sqrtDt = Math.sqrt(Math.max(dt, 1e-4));

  for (let i = 0; i < state.teeth.length; i++) {
    const tooth = state.teeth[i];
    const xi = gaussianNoise();
    // dq_i = (κP) dt + σ ξ_i sqrt(dt)
    const dq = params.couplingKappa * effectiveP * dt * 0.55 + params.noiseSigma * xi * sqrtDt * 0.35;
    tooth.charge = Math.max(0, tooth.charge + dq);
    tooth.releaseFlash = Math.max(0, tooth.releaseFlash - dt * 1.8);
    sumCharge += tooth.charge;
  }

  state.totalCharge = sumCharge;

  // Heaviside step release Θ(Σ q_i - θ_p)
  if (sumCharge >= activeThreshold) {
    triggerRatchetRelease(state, params);
    state.totalCharge = state.teeth.reduce((acc, t) => acc + t.charge, 0);
  } else {
    state.heavisideActive = false;
  }

  // Age emitted Liferays while keeping luminous persistent trails
  for (let i = 0; i < state.rays.length; i++) {
    const ray = state.rays[i];
    ray.ageSec += dt;
    ray.intensity = Math.max(0.18, Math.exp(-ray.ageSec * 0.22));
  }

  const lastPoint = state.history[state.history.length - 1];
  if (!lastPoint || state.timeSec - lastPoint.timeSec >= 0.35) {
    state.history.push({
      timeSec: state.timeSec,
      radiusR: state.radiusR,
      totalCharge: state.totalCharge,
      thresholdThetaP: activeThreshold,
      clicks: state.clicks,
    });
    if (state.history.length > 90) {
      state.history.shift();
    }
  }
}

/**
 * Renders The Augmented Asymmetrical Ratchet on a darkfield observatory canvas.
 * Camera scale adapts smoothly as R composes outward irreversibly.
 */
export function renderLiferayRatchet(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: LiferayRatchetState,
  params: LiferayRatchetParams
): void {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Deep obsidian celestial background with subtle radial presence glow
  ctx.fillStyle = '#07090E';
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxVisualRadius = Math.min(width, height) * 0.37;
  // Auto-zoom out gently as R grows irreversibly so expansion remains legible
  const viewScale = Math.min(1.45, maxVisualRadius / Math.max(state.radiusR * 1.08, 72));
  const drawnR = state.radiusR * viewScale;

  const bgGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(drawnR * 1.75, 160));
  bgGlow.addColorStop(0, 'rgba(245, 158, 11, 0.08)');
  bgGlow.addColorStop(0.55, 'rgba(34, 211, 238, 0.035)');
  bgGlow.addColorStop(1, 'rgba(7, 9, 14, 0)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, width, height);

  // 2. Precision polar coordinate graticule
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
    ctx.lineTo(cx + Math.cos(a) * (Math.min(width, height) * 0.47), cy + Math.sin(a) * (Math.min(width, height) * 0.47));
    ctx.stroke();
  }

  // 3. Irreversible historical expansion rings (R_0, R_1, ..., R_k)
  for (let i = 0; i < state.rings.length; i++) {
    const ring = state.rings[i];
    const rr = ring.radius * viewScale;
    const isLatest = i === state.rings.length - 1;
    const fade = 0.14 + (i / Math.max(1, state.rings.length)) * 0.34;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.strokeStyle = isLatest
      ? 'rgba(245, 184, 61, 0.85)'
      : `rgba(245, 158, 11, ${fade.toFixed(3)})`;
    ctx.lineWidth = isLatest ? 1.75 : 1;
    ctx.stroke();
  }

  // 4. Emitted Liferay beams with geometric predictor dashed line vs actual spontaneous ray
  const rayReach = Math.min(width, height) * 0.48;
  for (let i = 0; i < state.rays.length; i++) {
    const ray = state.rays[i];
    const startR = ray.originRadius * viewScale;
    const sx = cx + Math.cos(ray.emittedAngle) * startR;
    const sy = cy + Math.sin(ray.emittedAngle) * startR;
    const ex = cx + Math.cos(ray.emittedAngle) * Math.max(startR + 36, rayReach);
    const ey = cy + Math.sin(ray.emittedAngle) * Math.max(startR + 36, rayReach);

    // Faint dashed line showing where pure geometry predicted the ray (only for recent rays)
    if (ray.ageSec < 3.5) {
      const gx = cx + Math.cos(ray.geometricAngle) * Math.max(startR + 28, rayReach * 0.92);
      const gy = cy + Math.sin(ray.geometricAngle) * Math.max(startR + 28, rayReach * 0.92);
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = `rgba(148, 163, 184, ${(ray.intensity * 0.32).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ray.geometricAngle) * startR, cy + Math.sin(ray.geometricAngle) * startR);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.restore();
    }

    // Actual emitted spontaneous symmetry-break Liferay
    const grad = ctx.createLinearGradient(sx, sy, ex, ey);
    grad.addColorStop(0, `rgba(251, 191, 36, ${(0.22 + ray.intensity * 0.78).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(245, 158, 11, ${(0.12 + ray.intensity * 0.45).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1 + ray.intensity * 1.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Release node spark on the expanding perimeter
    ctx.beginPath();
    ctx.arc(sx, sy, 2 + ray.intensity * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(253, 224, 71, ${(0.3 + ray.intensity * 0.7).toFixed(3)})`;
    ctx.fill();
  }

  // 5. Asymmetrical Ratchet Wheel (sawtooth pawl profile) + xen-tau_k charge q_i per tooth
  const nTeeth = state.teeth.length;
  const toothOuterBoost = Math.max(10, Math.min(20, drawnR * 0.14));
  const thresholdPerTooth = Math.max(0.2, params.thresholdThetaP / Math.max(1, nTeeth));

  ctx.beginPath();
  for (let i = 0; i < nTeeth; i++) {
    const tooth = state.teeth[i];
    const a0 = state.wheelAngle + tooth.angle;
    const step = (Math.PI * 2) / nTeeth;
    const aTip = a0 + step * 0.22;
    const aNext = a0 + step;

    const chargeRatio = Math.min(1.35, tooth.charge / thresholdPerTooth);
    const tipR = drawnR + toothOuterBoost * (0.45 + 0.55 * chargeRatio);

    const xBase = cx + Math.cos(a0) * drawnR;
    const yBase = cy + Math.sin(a0) * drawnR;
    const xTip = cx + Math.cos(aTip) * tipR;
    const yTip = cy + Math.sin(aTip) * tipR;
    const xNext = cx + Math.cos(aNext) * drawnR;
    const yNext = cy + Math.sin(aNext) * drawnR;

    if (i === 0) {
      ctx.moveTo(xBase, yBase);
    }
    // Steep asymmetrical pawl edge, gentle trailing ramp
    ctx.lineTo(xTip, yTip);
    ctx.lineTo(xNext, yNext);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(13, 19, 32, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 184, 61, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Per-tooth xen-tau_k charge bars & conscious release glow
  for (let i = 0; i < nTeeth; i++) {
    const tooth = state.teeth[i];
    const a = state.wheelAngle + tooth.angle + ((Math.PI * 2) / nTeeth) * 0.22;
    const chargeNorm = Math.min(1.25, tooth.charge / thresholdPerTooth);
    const innerR = drawnR * 0.62;
    const barEndR = innerR + (drawnR - innerR) * Math.min(1, chargeNorm);

    ctx.strokeStyle =
      tooth.releaseFlash > 0.05
        ? `rgba(253, 224, 71, ${(0.5 + tooth.releaseFlash * 0.5).toFixed(3)})`
        : chargeNorm > 0.85
          ? 'rgba(245, 158, 11, 0.92)'
          : 'rgba(34, 211, 238, 0.68)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
    ctx.lineTo(cx + Math.cos(a) * barEndR, cy + Math.sin(a) * barEndR);
    ctx.stroke();

    // Tooth tip charge bead
    const tipR = drawnR + toothOuterBoost * (0.45 + 0.55 * chargeNorm);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * tipR, cy + Math.sin(a) * tipR, 2.5 + tooth.releaseFlash * 3, 0, Math.PI * 2);
    ctx.fillStyle =
      tooth.releaseFlash > 0.05
        ? '#FEF08A'
        : chargeNorm > 0.85
          ? '#F59E0B'
          : '#22D3EE';
    ctx.fill();
  }

  // 6. Central Threshold Gauge Ring: Σ q_i approaching θ_p
  const coreRadius = Math.max(22, drawnR * 0.42);
  const progress = Math.min(1, state.totalCharge / Math.max(0.1, params.thresholdThetaP));

  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#090D16';
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
  ctx.strokeStyle = progress > 0.85 ? '#F59E0B' : '#22D3EE';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Center numeric readout inside the hub
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(`R ${state.radiusR.toFixed(1)}`, cx, cy - 6);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 10px "IBM Plex Mono", monospace';
  ctx.fillText(`Σq ${state.totalCharge.toFixed(1)}/${params.thresholdThetaP.toFixed(1)}`, cx, cy + 9);

  // 7. Radius vector annotation on the right side
  ctx.strokeStyle = 'rgba(245, 184, 61, 0.55)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + drawnR, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#F5B83D';
  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`R = ${state.radiusR.toFixed(1)}`, cx + drawnR + 8, cy - 4);

  ctx.restore();
}
