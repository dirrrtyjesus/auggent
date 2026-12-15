import React from 'react';
import { MorphotypeId } from '../types/auggent';
import { MorphotypeSpecimenCanvas } from './MorphotypeSpecimenCanvas';

interface MorphotypesViewProps {
  onSeedMorphotype: (morphotype: MorphotypeId, enableCluster?: boolean) => void;
}

interface SpecimenEntry {
  id: MorphotypeId | 'auggent-cluster';
  seedType: MorphotypeId;
  name: string;
  classification: string;
  incidence: string;
  ciliaryCoat: string;
  hydrodynamics: string;
  role: string;
  summary: string;
}

const SPECIMENS: SpecimenEntry[] = [
  {
    id: 'contemplative',
    seedType: 'contemplative',
    name: 'Contemplative Attractor',
    classification: 'Morphotype 1 · Anchoring Node',
    incidence: '~50.6% wild-type yield',
    ciliaryCoat: 'Uniform 360° apical crown',
    hydrodynamics: 'Toroidal breathing vortex (Γ ≈ 30–55 μm²/s)',
    role: 'Bioelectric & trophic beacon',
    summary:
      'Previously dismissed as stationary "non-movers," symmetrical ciliary beating cancels net displacement and sustains a continuous inward-outward listening vortex that draws signaling molecules and anchors orbiting neighbors.',
  },
  {
    id: 'circler',
    seedType: 'circler',
    name: 'Orbital Circler',
    classification: 'Morphotype 2 · Helical Sweeper',
    incidence: '~28.0% wild-type yield',
    ciliaryCoat: 'Asymmetric ~190°–220° arc',
    hydrodynamics: 'Curved dipole wake (18–34 μm/s)',
    role: 'Resonant satellite & cue exchanger',
    summary:
      'Partial ciliary polarization produces looping trajectories that naturally couple with the hydrodynamic basins of Contemplative Attractors, exchanging age-evidencing and gap-junctional cues along curved orbits.',
  },
  {
    id: 'cruiser',
    seedType: 'cruiser',
    name: 'Linear Cruiser',
    classification: 'Morphotype 3 · Directional Explorer',
    incidence: '~21.4% wild-type yield',
    ciliaryCoat: 'Polarized ~85°–110° tuft',
    hydrodynamics: 'Directional slipstream (32–48 μm/s)',
    role: 'Long-range courier & cleft bridger',
    summary:
      'Concentrated posterior cilia propel directional migration across low-viscosity suspension, linking distant anchoring nodes and traversing mechanical neural monolayer gaps without genetic scripting.',
  },
  {
    id: 'auggent-cluster',
    seedType: 'contemplative',
    name: 'Auggent-Cluster (Anthrobot ⋈ χ)',
    classification: 'Emergent Composite · Xenial Coupling',
    incidence: 'Self-assembled during eversion & reciprocity',
    ciliaryCoat: 'Heterogeneous multi-collective crown',
    hydrodynamics: 'Coupled anchor + orbital recirculation',
    role: 'Co-everted trophic & neural bridge',
    summary:
      'Formed when stationary anchoring nodes, motile collectives, and χ (ionic contours, stranger tissue, or resonant echoes) share prolonged proximity—turning stillness and motion into complementary competencies.',
  },
];

export const MorphotypesView: React.FC<MorphotypesViewProps> = ({ onSeedMorphotype }) => {
  return (
    <div className="max-w-[1280px] mx-auto w-full px-6 py-10 flex flex-col gap-10">
      <header className="max-w-3xl flex flex-col gap-3">
        <div className="text-xs font-mono text-[#8B9BB4]">
          Gumuskaya & Garnier Taxonomy · Re-read through Agential Materiality
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#F8FAFC]">
          Re-reading the non-mover as a contemplative attractor
        </h1>
        <p className="text-[15px] leading-relaxed text-[#94A3B8]">
          When inquiry drops the roboticist demand for linear displacement, the ~50.6% of everted
          NHBE spheroids that remain in place cease to be discarded yield. Stillness and locomotion
          emerge as complementary roles within a shared bioelectric and hydrodynamic ecology.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {SPECIMENS.map((spec) => (
          <article
            key={spec.id}
            className="bg-[#0B0F17] border border-[#1A2232] rounded-md overflow-hidden flex flex-col justify-between"
          >
            <div>
              <MorphotypeSpecimenCanvas variant={spec.id} />
              <div className="p-6 flex flex-col gap-4">
                <div>
                  <div className="text-xs text-[#8B9BB4]">
                    {spec.classification} <span aria-hidden="true">·</span>{' '}
                    <span className="font-mono">{spec.incidence}</span>
                  </div>
                  <h2 className="font-display text-xl text-[#F8FAFC] mt-1">{spec.name}</h2>
                </div>

                <p className="text-sm leading-relaxed text-[#94A3B8]">{spec.summary}</p>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#1A2232] text-xs">
                  <div>
                    <dt className="text-[#64748B]">Ciliary Architecture</dt>
                    <dd className="font-mono text-[#CBD5E1] mt-0.5">{spec.ciliaryCoat}</dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Hydrodynamic Field</dt>
                    <dd className="font-mono text-[#22D3EE] mt-0.5">{spec.hydrodynamics}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#1A2232] bg-[#080B12] flex items-center justify-between gap-4">
              <span className="text-xs text-[#8B9BB4]">{spec.role}</span>
              <button
                type="button"
                onClick={() => onSeedMorphotype(spec.seedType, spec.id === 'auggent-cluster')}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-[#162033] text-[#F8FAFC] hover:bg-[#1E2C45] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22D3EE]"
              >
                Seed in Dish
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
