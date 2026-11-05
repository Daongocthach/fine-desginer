import { useEffect, useState } from 'react';
import { Boxes, Hash, Maximize2, Package, RotateCcw, Settings2, X } from 'lucide-react';
import type { CastingMachine } from '../../../../scada_platform/frontend/src/types/scada';
import { StatusBadge } from '../../../../scada_platform/frontend/src/components/StatusBadge';
import { TemperatureGrid } from '../../../../scada_platform/frontend/src/components/TemperatureGrid';
import a2002041MoldImage from '../../assets/images/A2002041_casting.png';
import a2512110MoldImage from '../../assets/images/A2512110_casting.png';
import fallbackMoldImage from '../../assets/images/mold.png';

const moldImagesByProduct: Record<string, string> = {
  A2002041: a2002041MoldImage,
  A2512110: a2512110MoldImage,
};

export function MachineCard({ machine }: { machine: CastingMachine }) {
  const [cycleCount, setCycleCount] = useState(machine.cycleCount);
  const [cavityCount, setCavityCount] = useState(machine.cavityCount);
  const [draftCavityCount, setDraftCavityCount] = useState(machine.cavityCount);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const productionQuantity = cycleCount * cavityCount;
  const moldImage = moldImagesByProduct[machine.productCode.trim().toUpperCase()] ?? fallbackMoldImage;

  useEffect(() => setCycleCount(machine.cycleCount), [machine.cycleCount]);
  useEffect(() => {
    setCavityCount(machine.cavityCount);
    setDraftCavityCount(machine.cavityCount);
  }, [machine.cavityCount]);

  useEffect(() => {
    if (!imageOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setImageOpen(false);
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [imageOpen]);

  function openSettings() {
    setDraftCavityCount(cavityCount);
    setSettingsOpen(true);
  }

  function saveSettings() {
    setCavityCount(draftCavityCount);
    setSettingsOpen(false);
  }

  function resetCycleCount() {
    if (window.confirm(`Reset the cycle count for ${machine.name}?`)) {
      setCycleCount(0);
      setSettingsOpen(false);
    }
  }

  return (
    <article className="machine-card">
      <div className="card-heading machine-heading">
        <h2>{machine.name}</h2>
        <div className="machine-state-badges">{machine.mode && <StatusBadge value={machine.mode}/>}<StatusBadge value={machine.status} /></div>
      </div>
      <div className="machine-upper">
        <button type="button" className="mold-visual" onClick={() => setImageOpen(true)} aria-label={`Enlarge mold image for ${machine.name}`}>
          <img src={moldImage} alt={`${machine.moldImageLabel} mold`} />
          <span className="mold-zoom-hint"><Maximize2 size={15}/> Enlarge</span>
        </button>
        <div className="machine-facts">
          <div className="product-fact"><Package size={18}/><span>Product code</span><strong>{machine.productCode}</strong></div>
          <div><Boxes size={18}/><span>Mold ID</span><strong>{machine.moldId}</strong></div>
          <div className="production-counter">
            <div className="production-counter-title"><Hash size={18}/><span>Production counter</span><button type="button" onClick={openSettings} title="Counter settings" aria-label={`Counter settings for ${machine.name}`}><Settings2 size={16}/></button></div>
            <dl>
              <div><dt>Cycles</dt><dd>{cycleCount.toLocaleString()}</dd></div>
              <div><dt>Cavities</dt><dd>{cavityCount}</dd></div>
              <div><dt>Quantity</dt><dd>{productionQuantity.toLocaleString()} <small>pcs</small></dd></div>
            </dl>
          </div>
        </div>
      </div>
      <TemperatureGrid points={machine.temperatures} />
      {imageOpen && (
        <div className="mold-lightbox" role="presentation" onMouseDown={() => setImageOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label={`${machine.name} mold image`} onMouseDown={(event) => event.stopPropagation()}>
            <header><div><span>{machine.name}</span><strong>{machine.moldId || '---'}</strong></div><button type="button" onClick={() => setImageOpen(false)} aria-label="Close enlarged mold image"><X size={22}/></button></header>
            <img src={moldImage} alt={`${machine.moldImageLabel} mold enlarged`} />
          </section>
        </div>
      )}
      {settingsOpen && (
        <div className="counter-dialog-backdrop" role="presentation" onMouseDown={() => setSettingsOpen(false)}>
          <section className="counter-dialog" role="dialog" aria-modal="true" aria-labelledby={`counter-title-${machine.id}`} onMouseDown={(event) => event.stopPropagation()}>
            <header><div><span className="eyebrow">PRODUCTION COUNTER</span><h2 id={`counter-title-${machine.id}`}>{machine.name}</h2></div><button type="button" onClick={() => setSettingsOpen(false)} title="Close" aria-label="Close"><X size={19}/></button></header>
            <div className="counter-dialog-body">
              <div className="counter-context"><span>Product code<strong>{machine.productCode}</strong></span><span>Mold ID<strong>{machine.moldId}</strong></span><span>Current cycle<strong>{cycleCount.toLocaleString()}</strong></span></div>
              <fieldset><legend>Mold cavities</legend><div className="cavity-options">{([2, 4] as const).map((value) => <button type="button" className={draftCavityCount === value ? 'active' : ''} onClick={() => setDraftCavityCount(value)} key={value}>{value} cavities</button>)}</div></fieldset>
              <div className="counter-preview"><span>Calculated production quantity</span><strong>{(cycleCount * draftCavityCount).toLocaleString()} <small>pcs</small></strong></div>
            </div>
            <footer><button type="button" className="reset-counter" onClick={resetCycleCount}><RotateCcw size={15}/>Reset cycle</button><button type="button" className="cancel-counter" onClick={() => setSettingsOpen(false)}>Cancel</button><button type="button" className="save-counter" onClick={saveSettings}>Apply</button></footer>
          </section>
        </div>
      )}
    </article>
  );
}
