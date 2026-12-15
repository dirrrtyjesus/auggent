import React, { useEffect, useRef } from 'react';
import { MorphotypeId, Spheroid } from '../types/auggent';
import { createSpheroid } from '../engine/biophysics';
import { drawSpheroid } from '../engine/renderer';

interface MorphotypeSpecimenCanvasProps {
  variant: MorphotypeId | 'auggent-cluster';
}

export const MorphotypeSpecimenCanvas: React.FC<MorphotypeSpecimenCanvasProps> = ({ variant }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = 320;
    const height = 188;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const primaryMorph: MorphotypeId =
      variant === 'auggent-cluster' ? 'contemplative' : variant;
    const main: Spheroid = createSpheroid(width * 0.5, height * 0.5, primaryMorph, 1, 1);
    main.radius = variant === 'contemplative' ? 28 : variant === 'auggent-cluster' ? 24 : 22;
    main.chiCoupling = variant === 'auggent-cluster' ? 0.92 : 0.45;
    main.isAuggentCluster = variant === 'auggent-cluster';

    const companion: Spheroid | null =
      variant === 'auggent-cluster'
        ? createSpheroid(width * 0.5 + 48, height * 0.5, 'circler', 1, 2)
        : null;
    if (companion) {
      companion.radius = 15;
      companion.isAuggentCluster = true;
      companion.chiCoupling = 0.85;
    }

    // Mini streamline particles
    const particles = Array.from({ length: 42 }, (_, i) => ({
      angle: (i / 42) * Math.PI * 2,
      radius: 36 + (i % 5) * 12,
      speed: 0.4 + (i % 3) * 0.25,
    }));

    let rafId = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const t = (now - start) / 1000;
      ctx.fillStyle = '#07090E';
      ctx.fillRect(0, 0, width, height);

      // Subtle crosshair reticule
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(width * 0.5, 0);
      ctx.lineTo(width * 0.5, height);
      ctx.moveTo(0, height * 0.5);
      ctx.lineTo(width, height * 0.5);
      ctx.stroke();

      main.phase = t * 1.4;

      if (variant === 'contemplative') {
        // Stationary anchoring coordinate with luminous toroidal breathing vortex
        main.x = width * 0.5 + Math.sin(t * 1.3) * 1.6;
        main.y = height * 0.5 + Math.cos(t * 1.1) * 1.6;

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
        ctx.lineWidth = 1.1;
        particles.forEach((p, idx) => {
          const a = p.angle + t * p.speed;
          const r = p.radius + Math.sin(t * 1.8 + idx) * 6;
          const x1 = main.x + Math.cos(a) * r;
          const y1 = main.y + Math.sin(a) * r;
          const x0 = main.x + Math.cos(a - 0.14) * r;
          const y0 = main.y + Math.sin(a - 0.14) * r;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        });
      } else if (variant === 'circler') {
        const orbitR = 34;
        const a = t * 1.15;
        main.x = width * 0.5 + Math.cos(a) * orbitR;
        main.y = height * 0.5 + Math.sin(a) * orbitR;
        main.heading = a + Math.PI * 0.5;
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.18)';
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.5, orbitR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (variant === 'cruiser') {
        const cycle = ((t * 48) % (width + 80)) - 40;
        main.x = cycle;
        main.y = height * 0.5 + Math.sin(t * 1.8) * 14;
        main.heading = Math.atan2(Math.cos(t * 1.8) * 14 * 1.8, 48);
        // Slipstream wake
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
        ctx.lineWidth = 1;
        for (let k = 1; k <= 5; k++) {
          ctx.beginPath();
          ctx.moveTo(main.x - k * 14, main.y - 8 + k * 2);
          ctx.lineTo(main.x - k * 14 - 16, main.y - 10 + k * 2.5);
          ctx.moveTo(main.x - k * 14, main.y + 8 - k * 2);
          ctx.lineTo(main.x - k * 14 - 16, main.y + 10 - k * 2.5);
          ctx.stroke();
        }
      } else if (variant === 'auggent-cluster' && companion) {
        main.x = width * 0.44;
        main.y = height * 0.5;
        const a = t * 0.85;
        companion.x = main.x + Math.cos(a) * 58;
        companion.y = main.y + Math.sin(a) * 44;
        companion.heading = a + Math.PI * 0.5;
        companion.phase = main.phase + 0.2;

        // Soft χ stranger tissue partner
        const chiX = width * 0.67;
        const chiY = height * 0.54;
        const chiGrad = ctx.createRadialGradient(chiX, chiY, 2, chiX, chiY, 34);
        chiGrad.addColorStop(0, 'rgba(52, 211, 153, 0.34)');
        chiGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
        ctx.fillStyle = chiGrad;
        ctx.beginPath();
        ctx.arc(chiX, chiY, 34, 0, Math.PI * 2);
        ctx.fill();

        // Trophic whispering filaments
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(main.x, main.y);
        ctx.quadraticCurveTo(width * 0.56, height * 0.42, chiX, chiY);
        ctx.moveTo(main.x, main.y);
        ctx.quadraticCurveTo(
          (main.x + companion.x) * 0.5,
          (main.y + companion.y) * 0.5 - 12,
          companion.x,
          companion.y
        );
        ctx.stroke();

        ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
        ctx.font = 'italic 500 13px "Fraunces", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('χ', chiX, chiY + 4);

        drawSpheroid(ctx, companion, t, false, false);
      }

      drawSpheroid(ctx, main, t, false, false);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[188px] block bg-[#07090E] border-b border-[#1A2232]"
    />
  );
};
