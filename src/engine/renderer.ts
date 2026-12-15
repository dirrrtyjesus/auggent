import {
  LayerVisibility,
  SimulationParams,
  SimulationState,
  Spheroid,
  StrangerCluster,
} from '../types/auggent';
import { UM_PER_PX } from './biophysics';

/**
 * Renders the live darkfield / confocal fluorescence microscopy dish onto a 2D canvas.
 */
export function renderDish(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  params: SimulationParams,
  layers: LayerVisibility,
  selectedId: string | null
): void {
  const { width, height, timeSec } = state;

  // 1. Deep obsidian darkfield microscopy backdrop
  ctx.fillStyle = '#07090E';
  ctx.fillRect(0, 0, width, height);

  // Subtle radial optical vignette mimicking an inverted darkfield condenser
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.12,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  vignette.addColorStop(0, 'rgba(18, 28, 44, 0.28)');
  vignette.addColorStop(0.7, 'rgba(9, 13, 21, 0.08)');
  vignette.addColorStop(1, 'rgba(4, 6, 10, 0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // 2. Calibrated microscopy stage reticule (subtle 60px grid ≈ 51 μm)
  drawStageGrid(ctx, width, height, params.stiffnessPa);

  // 3. Optional 2D Neural Monolayer Scratch Cleft
  if (params.neuralCleftActive) {
    drawNeuralCleft(ctx, state);
  }

  // 4. Bioelectric Shadow-Field Layer (iso-potential Vmem contours)
  if (layers.bioelectric) {
    drawBioelectricField(ctx, state, params);
  }

  // 5. Hydrodynamic PIV Flow Field (toroidal breathing vortices & wakes)
  if (layers.flowField) {
    drawFlowField(ctx, state);
  }

  // 6. Non-Coercive Co-Witness Ripples
  drawWitnessRipples(ctx, state);

  // 7. Xenial Co-Culture Stranger Tissue Clusters (when co-culture active)
  if (params.chiModality === 'co-culture') {
    for (let i = 0; i < state.guests.length; i++) {
      drawStrangerCluster(ctx, state.guests[i], timeSec);
    }
  }

  // 8. Gap-Junctional Resonance & Trophic Whispering Filaments
  if (layers.trophicLinks) {
    drawTrophicLinks(ctx, state);
  }

  // 9. Spheroids (NHBE Collectives & Auggent-Clusters)
  for (let i = 0; i < state.spheroids.length; i++) {
    const s = state.spheroids[i];
    drawSpheroid(ctx, s, timeSec, layers.labels, s.id === selectedId);
  }

  // 10. Calibrated physical scale bar (100 μm) in bottom-left
  drawScaleBar(ctx, width, height);
}

function drawStageGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stiffnessPa: number
): void {
  const step = 64;
  ctx.save();
  // Higher Matrigel stiffness gently reveals subtle extracellular matrix mesh opacity
  const matrixAlpha = 0.032 + Math.min(stiffnessPa / 450, 1) * 0.048;
  ctx.strokeStyle = `rgba(148, 163, 184, ${matrixAlpha.toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();

  // Subtle Matrigel fibrous texture when stiffness > 120 Pa
  if (stiffnessPa > 120) {
    const fiberAlpha = ((stiffnessPa - 120) / 330) * 0.085;
    ctx.strokeStyle = `rgba(125, 162, 198, ${fiberAlpha.toFixed(3)})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const y0 = ((i * 53) % height);
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(
        width * 0.33,
        y0 + Math.sin(i * 1.9) * 32,
        width * 0.66,
        y0 - Math.cos(i * 1.3) * 32,
        width,
        y0 + Math.sin(i) * 18
      );
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawNeuralCleft(ctx: CanvasRenderingContext2D, state: SimulationState): void {
  const { width, height, neuralBridges, timeSec } = state;
  const cx = width * 0.5;
  const cleftHalf = 58;

  ctx.save();
  // Left & Right 2D neural tissue monolayers
  const leftGrad = ctx.createLinearGradient(0, 0, cx - cleftHalf, 0);
  leftGrad.addColorStop(0, 'rgba(30, 58, 72, 0.16)');
  leftGrad.addColorStop(0.85, 'rgba(52, 211, 153, 0.065)');
  leftGrad.addColorStop(1, 'rgba(52, 211, 153, 0.14)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, cx - cleftHalf, height);

  const rightGrad = ctx.createLinearGradient(cx + cleftHalf, 0, width, 0);
  rightGrad.addColorStop(0, 'rgba(52, 211, 153, 0.14)');
  rightGrad.addColorStop(0.15, 'rgba(52, 211, 153, 0.065)');
  rightGrad.addColorStop(1, 'rgba(30, 58, 72, 0.16)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(cx + cleftHalf, 0, width - (cx + cleftHalf), height);

  // Scratched wound margins (subtle organic dashed edge)
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(cx - cleftHalf, 0);
  ctx.lineTo(cx - cleftHalf, height);
  ctx.moveTo(cx + cleftHalf, 0);
  ctx.lineTo(cx + cleftHalf, height);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle label at top of cleft
  ctx.fillStyle = 'rgba(110, 231, 183, 0.58)';
  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('2D NEURAL MONOLAYER CLEFT (100 μm)', cx, 22);

  // Organic neurite bridges extending across the scratch cleft
  for (let i = 0; i < neuralBridges.length; i++) {
    const b = neuralBridges[i];
    const span = cleftHalf * 2 * b.progress;
    if (span < 3) continue;

    const xLeft = cx - cleftHalf;
    const xRight = cx + cleftHalf;
    const midY = b.y + b.curvature * 0.45 + Math.sin(timeSec * 0.8 + i) * 1.5;

    ctx.lineWidth = b.thickness;
    if (b.progress >= 0.92) {
      // Completed bridge spans continuously from left bank to right bank
      const grad = ctx.createLinearGradient(xLeft, b.y, xRight, b.y);
      grad.addColorStop(0, 'rgba(52, 211, 153, 0.48)');
      grad.addColorStop(0.5, 'rgba(167, 243, 208, 0.78)');
      grad.addColorStop(1, 'rgba(52, 211, 153, 0.48)');
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(xLeft, b.y);
      ctx.quadraticCurveTo(cx, midY, xRight, b.y + b.curvature * 0.15);
      ctx.stroke();
    } else {
      // Growing bilateral neurite sprouts reaching toward the middle
      const halfSpan = span * 0.5;
      ctx.strokeStyle = `rgba(52, 211, 153, ${(0.28 + b.resonance * 0.42).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(xLeft, b.y);
      ctx.quadraticCurveTo(xLeft + halfSpan * 0.6, midY, xLeft + halfSpan, b.y + b.curvature * 0.2);
      ctx.moveTo(xRight, b.y + b.curvature * 0.15);
      ctx.quadraticCurveTo(
        xRight - halfSpan * 0.6,
        midY,
        xRight - halfSpan,
        b.y + b.curvature * 0.25
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBioelectricField(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  params: SimulationParams
): void {
  ctx.save();
  const isShadowMode = params.chiModality === 'shadow-field';

  // Render shadow-field ionic wells as soft topographic iso-potential rings
  if (isShadowMode) {
    for (let i = 0; i < state.wells.length; i++) {
      const w = state.wells[i];
      const isDepol = w.polarity > 0;
      const baseColor = isDepol ? '245, 158, 11' : '34, 211, 238';
      const alpha = (0.09 + params.openness * 0.08) * w.strength;

      const grad = ctx.createRadialGradient(w.x, w.y, 4, w.x, w.y, w.radius);
      grad.addColorStop(0, `rgba(${baseColor}, ${(alpha * 1.4).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(${baseColor}, ${(alpha * 0.55).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${baseColor}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle concentric iso-potential contours (3 rings)
      ctx.strokeStyle = `rgba(${baseColor}, ${(0.12 + params.openness * 0.12).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      for (let ring = 1; ring <= 3; ring++) {
        const r = (w.radius * ring) / 3.3 + Math.sin(state.timeSec * 0.9 + ring) * 3;
        ctx.beginPath();
        ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Render each spheroid's subtle bioelectric membrane aura & contemplative listening basin
  for (let i = 0; i < state.spheroids.length; i++) {
    const s = state.spheroids[i];
    const depolNorm = Math.max(0, Math.min(1, (s.vmem + 58) / 38));
    const haloR =
      s.morphotype === 'contemplative'
        ? s.radius * (2.6 + s.eversion * 1.4 + Math.sin(s.phase) * 0.25)
        : s.radius * (1.85 + s.chiCoupling * 0.65);

    const rCol = Math.round(34 + depolNorm * 211);
    const gCol = Math.round(211 - depolNorm * 53);
    const bCol = Math.round(238 - depolNorm * 227);

    const grad = ctx.createRadialGradient(s.x, s.y, s.radius * 0.4, s.x, s.y, haloR);
    grad.addColorStop(
      0,
      `rgba(${rCol}, ${gCol}, ${bCol}, ${(0.12 + s.chiCoupling * 0.12).toFixed(3)})`
    );
    grad.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, haloR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFlowField(ctx: CanvasRenderingContext2D, state: SimulationState): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < state.tracers.length; i++) {
    const t = state.tracers[i];
    const life = Math.sin((t.age / t.maxAge) * Math.PI);
    const dx = t.x - t.px;
    const dy = t.y - t.py;
    const speed = Math.sqrt(dx * dx + dy * dy);
    if (speed < 0.08 || speed > 28) continue;

    const alpha = Math.min(0.68, life * (0.14 + t.inVortex * 0.42 + speed * 0.04));
    // Toroidal vortex streamlines glow warm cyan-teal; ambient drift stays muted cool slate
    ctx.strokeStyle =
      t.inVortex > 0.35
        ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
        : `rgba(148, 163, 184, ${(alpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = t.inVortex > 0.45 ? 1.35 : 0.9;
    ctx.beginPath();
    ctx.moveTo(t.px - dx * 2.1, t.py - dy * 2.1);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWitnessRipples(ctx: CanvasRenderingContext2D, state: SimulationState): void {
  if (state.ripples.length === 0) return;
  ctx.save();
  for (let i = 0; i < state.ripples.length; i++) {
    const r = state.ripples[i];
    ctx.strokeStyle = `rgba(245, 158, 11, ${(r.intensity * 0.52).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();

    if (r.radius > 14) {
      ctx.strokeStyle = `rgba(34, 211, 238, ${(r.intensity * 0.26).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius - 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStrangerCluster(
  ctx: CanvasRenderingContext2D,
  g: StrangerCluster,
  timeSec: number
): void {
  ctx.save();
  ctx.translate(g.x, g.y);

  // Subtle welcoming viridian aura
  const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, g.radius * 2.3);
  aura.addColorStop(0, `rgba(52, 211, 153, ${(0.18 + g.coEversion * 0.16).toFixed(3)})`);
  aura.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, g.radius * 2.3, 0, Math.PI * 2);
  ctx.fill();

  if (g.guestType === 'schwann') {
    // Autologous Schwann cells: elongated bipolar glial spindles radiating softly
    for (let i = 0; i < 5; i++) {
      const ang = g.seed + (i / 5) * Math.PI * 2 + Math.sin(timeSec * 0.6 + i) * 0.08;
      ctx.save();
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(g.radius * 0.35, 0, g.radius * 0.72, g.radius * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Nucleus
      ctx.fillStyle = 'rgba(167, 243, 208, 0.78)';
      ctx.beginPath();
      ctx.arc(g.radius * 0.25, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (g.guestType === 'commensal') {
    // Commensal microbial consortium: delicate symbiotic micro-colony cluster
    for (let i = 0; i < 14; i++) {
      const ang = g.seed * 3.1 + i * 2.399;
      const dist = Math.sqrt(i / 14) * g.radius * 0.95;
      const ox = Math.cos(ang + timeSec * 0.25) * dist;
      const oy = Math.sin(ang + timeSec * 0.25) * dist;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(52, 211, 153, 0.75)' : 'rgba(110, 231, 183, 0.55)';
      ctx.beginPath();
      ctx.ellipse(ox, oy, 3.2, 1.7, ang, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Soft conductive hydrogel: porous hexagonal biopolymer scaffold
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + timeSec * 0.08;
      const px = Math.cos(a) * g.radius;
      const py = Math.sin(a) * g.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner conductive lattice threads
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI + timeSec * 0.08;
      ctx.moveTo(Math.cos(a) * g.radius, Math.sin(a) * g.radius);
      ctx.lineTo(-Math.cos(a) * g.radius, -Math.sin(a) * g.radius);
    }
    ctx.stroke();
  }

  // Subtle χ glyph marker
  ctx.fillStyle = 'rgba(167, 243, 208, 0.85)';
  ctx.font = 'italic 500 11px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('χ', 0, g.radius + 13);

  ctx.restore();
}

function drawTrophicLinks(ctx: CanvasRenderingContext2D, state: SimulationState): void {
  if (state.links.length === 0) return;
  ctx.save();
  for (let i = 0; i < state.links.length; i++) {
    const l = state.links[i];
    const mx = (l.x1 + l.x2) * 0.5;
    const my = (l.y1 + l.y2) * 0.5;
    const dx = l.x2 - l.x1;
    const dy = l.y2 - l.y1;
    const perpX = -dy * 0.1;
    const perpY = dx * 0.1;

    if (l.kind === 'co-eversion') {
      ctx.strokeStyle = `rgba(52, 211, 153, ${(l.strength * 0.62).toFixed(3)})`;
      ctx.lineWidth = 1.25;
    } else if (l.kind === 'trophic-whisper') {
      ctx.strokeStyle = `rgba(245, 158, 11, ${(l.strength * 0.48).toFixed(3)})`;
      ctx.lineWidth = 1.1;
    } else {
      ctx.strokeStyle = `rgba(34, 211, 238, ${(l.strength * 0.36).toFixed(3)})`;
      ctx.lineWidth = 0.9;
    }

    ctx.beginPath();
    ctx.moveTo(l.x1, l.y1);
    ctx.quadraticCurveTo(mx + perpX, my + perpY, l.x2, l.y2);
    ctx.stroke();

    // Subtle traveling signal vesicle along strong trophic bonds
    if (l.strength > 0.45) {
      const t = (state.timeSec * 0.55 + i * 0.37) % 1;
      const inv = 1 - t;
      const px = inv * inv * l.x1 + 2 * inv * t * (mx + perpX) + t * t * l.x2;
      const py = inv * inv * l.y1 + 2 * inv * t * (my + perpY) + t * t * l.y2;
      ctx.fillStyle =
        l.kind === 'co-eversion'
          ? 'rgba(167, 243, 208, 0.85)'
          : l.kind === 'trophic-whisper'
            ? 'rgba(253, 224, 71, 0.85)'
            : 'rgba(165, 243, 252, 0.78)';
      ctx.beginPath();
      ctx.arc(px, py, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawSpheroid(
  ctx: CanvasRenderingContext2D,
  s: Spheroid,
  timeSec: number,
  showLabel: boolean,
  isSelected: boolean
): void {
  ctx.save();

  // 1. Faint locomotion wake trail for motile morphotypes
  if (s.trail.length > 2) {
    ctx.beginPath();
    for (let i = 0; i < s.trail.length; i++) {
      const p = s.trail[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle =
      s.morphotype === 'circler' ? 'rgba(34, 211, 238, 0.16)' : 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  ctx.translate(s.x, s.y);

  // 2. Contemplative Attractor subtle toroidal listening ring
  if (s.morphotype === 'contemplative' && s.eversion > 0.25) {
    const breath = 1 + Math.sin(s.phase) * 0.08;
    ctx.strokeStyle = `rgba(245, 158, 11, ${(0.18 + s.chiCoupling * 0.25).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, s.radius * 1.9 * breath, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 3. Beating Cilia (Mechanosensory Antennae & Oars)
  // Apical-in (eversion ~ 0): cilia point inward toward the lumen.
  // Apical-out (eversion ~ 1): cilia extend outward around the exterior arc defined by ciliaSymmetry.
  const ciliaCount = s.morphotype === 'contemplative' ? 32 : s.morphotype === 'circler' ? 22 : 16;
  const arcSpan = Math.PI * 2 * s.ciliaSymmetry;
  const arcCenter = s.heading + Math.PI; // cilia beat rearward for polarized movers

  for (let i = 0; i < ciliaCount; i++) {
    const frac = ciliaCount > 1 ? i / (ciliaCount - 1) - 0.5 : 0;
    const angle =
      s.morphotype === 'contemplative'
        ? (i / ciliaCount) * Math.PI * 2
        : arcCenter + frac * arcSpan;

    // Metachronal traveling wave along ciliary crown
    const beatWave = Math.sin(timeSec * 8.5 + i * 0.65 + s.phase);
    const outFactor = s.eversion * 2 - 1; // -1 = inward, +1 = outward
    const ciliaLen = (4.5 + s.radius * 0.26) * Math.abs(outFactor);

    const baseR = s.radius * (outFactor >= 0 ? 0.96 : 0.72);
    const x0 = Math.cos(angle) * baseR;
    const y0 = Math.sin(angle) * baseR;

    const tipDir = outFactor >= 0 ? angle : angle + Math.PI;
    const bend = beatWave * 0.42;
    const xCtrl = x0 + Math.cos(tipDir + bend * 0.5) * (ciliaLen * 0.55);
    const yCtrl = y0 + Math.sin(tipDir + bend * 0.5) * (ciliaLen * 0.55);
    const x1 = x0 + Math.cos(tipDir + bend) * ciliaLen;
    const y1 = y0 + Math.sin(tipDir + bend) * ciliaLen;

    ctx.strokeStyle =
      s.isAuggentCluster
        ? 'rgba(110, 231, 183, 0.72)'
        : s.morphotype === 'contemplative'
          ? 'rgba(251, 191, 36, 0.68)'
          : 'rgba(103, 232, 249, 0.68)';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(xCtrl, yCtrl, x1, y1);
    ctx.stroke();
  }

  // 4. Translucent Somatic Cell Collective Body (Darkfield Membrane Halo + Multicellular Lobes)
  const coreGrad = ctx.createRadialGradient(0, 0, s.radius * 0.15, 0, 0, s.radius);
  if (s.morphotype === 'contemplative') {
    coreGrad.addColorStop(0, 'rgba(30, 41, 59, 0.55)');
    coreGrad.addColorStop(0.7, 'rgba(245, 158, 11, 0.18)');
    coreGrad.addColorStop(1, 'rgba(251, 191, 36, 0.42)');
  } else if (s.morphotype === 'circler') {
    coreGrad.addColorStop(0, 'rgba(22, 36, 54, 0.55)');
    coreGrad.addColorStop(0.7, 'rgba(6, 182, 212, 0.18)');
    coreGrad.addColorStop(1, 'rgba(34, 211, 238, 0.42)');
  } else {
    coreGrad.addColorStop(0, 'rgba(24, 34, 48, 0.55)');
    coreGrad.addColorStop(0.7, 'rgba(148, 163, 184, 0.2)');
    coreGrad.addColorStop(1, 'rgba(226, 232, 240, 0.46)');
  }

  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
  ctx.fill();

  // Individual somatic cell lobes (organoid cellularity)
  for (let i = 0; i < s.lobes.length; i++) {
    const lobe = s.lobes[i];
    const ang = lobe.angle + s.heading * 0.25;
    const dist = s.radius * lobe.radialScale * 0.64;
    const lx = Math.cos(ang) * dist;
    const ly = Math.sin(ang) * dist;
    const lr = s.radius * lobe.size;

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Faint cellular nucleus
    ctx.fillStyle =
      s.morphotype === 'contemplative'
        ? 'rgba(253, 230, 138, 0.34)'
        : 'rgba(186, 230, 253, 0.32)';
    ctx.beginPath();
    ctx.arc(lx * 0.92, ly * 0.92, lr * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer darkfield refractive rim (bright DIC / darkfield edge)
  ctx.strokeStyle = s.isAuggentCluster
    ? 'rgba(52, 211, 153, 0.85)'
    : s.morphotype === 'contemplative'
      ? 'rgba(251, 191, 36, 0.78)'
      : s.morphotype === 'circler'
        ? 'rgba(34, 211, 238, 0.76)'
        : 'rgba(226, 232, 240, 0.72)';
  ctx.lineWidth = s.isAuggentCluster ? 1.5 : 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
  ctx.stroke();

  // Inner lumen indicator (prominent when apical-in, receding as polarity everts outward)
  const lumenAlpha = 0.45 * (1 - s.eversion * 0.65);
  ctx.strokeStyle = `rgba(148, 163, 184, ${lumenAlpha.toFixed(3)})`;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, s.radius * (0.42 - s.eversion * 0.14), 0, Math.PI * 2);
  ctx.stroke();

  // Selection inspection reticle
  if (isSelected) {
    const rSel = s.radius + 11;
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.25;
    const corner = 7;
    // Four delicate corner brackets
    ctx.beginPath();
    ctx.moveTo(-rSel, -rSel + corner);
    ctx.lineTo(-rSel, -rSel);
    ctx.lineTo(-rSel + corner, -rSel);

    ctx.moveTo(rSel - corner, -rSel);
    ctx.lineTo(rSel, -rSel);
    ctx.lineTo(rSel, -rSel + corner);

    ctx.moveTo(rSel, rSel - corner);
    ctx.lineTo(rSel, rSel);
    ctx.lineTo(rSel - corner, rSel);

    ctx.moveTo(-rSel + corner, rSel);
    ctx.lineTo(-rSel, rSel);
    ctx.lineTo(-rSel, rSel - corner);
    ctx.stroke();
  }

  // Optional clean scientific specimen label
  if (showLabel || isSelected) {
    ctx.fillStyle = isSelected ? '#F8FAFC' : 'rgba(203, 213, 225, 0.72)';
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    const tag = s.isAuggentCluster ? `${s.label} ⋈ χ` : s.label;
    ctx.fillText(tag, 0, s.radius + 18);
  }

  ctx.restore();
}

function drawScaleBar(ctx: CanvasRenderingContext2D, _width: number, height: number): void {
  const pxFor100Um = Math.round(100 / UM_PER_PX);
  const x0 = 20;
  const y0 = height - 22;

  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.68)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + pxFor100Um, y0);
  ctx.moveTo(x0, y0 - 4);
  ctx.lineTo(x0, y0 + 4);
  ctx.moveTo(x0 + pxFor100Um, y0 - 4);
  ctx.lineTo(x0 + pxFor100Um, y0 + 4);
  ctx.stroke();

  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('100 μm', x0, y0 - 8);
  ctx.restore();
}
