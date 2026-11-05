import { useState } from 'react';
import { Save, Settings2, X } from 'lucide-react';

type Point = { zeroPercentMm: number | null; fullPercentMm: number | null };
type Calibration = { furnaces: Record<'C' | 'D', Point> };

const emptyCalibration: Calibration = {
  furnaces: {
    C: { zeroPercentMm: null, fullPercentMm: 1400 },
    D: { zeroPercentMm: null, fullPercentMm: 1400 },
  },
};

export function LiquidLevelCalibration({ token, canEdit }: { token: string | null; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<Calibration>(emptyCalibration);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function openDialog() {
    setError('');
    setOpen(true);
    if (!token) return;
    try {
      const response = await fetch('/api/aluminium-casting/liquid-level-calibration', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Cannot load calibration');
      setValue(await response.json() as Calibration);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Cannot load calibration');
    }
  }

  function change(code: 'C' | 'D', field: keyof Point, raw: string) {
    setValue((current) => ({
      furnaces: {
        ...current.furnaces,
        [code]: { ...current.furnaces[code], [field]: raw === '' ? null : Number(raw) },
      },
    }));
  }

  async function save() {
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/aluminium-casting/liquid-level-calibration', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(value),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.detail ?? 'Cannot save calibration');
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Cannot save calibration');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button type="button" className="level-calibration-button" onClick={() => void openDialog()} title="Configure liquid level calibration"><Settings2 size={15}/>Calibrate level</button>
    {open && <div className="counter-dialog-backdrop" role="presentation" onMouseDown={() => setOpen(false)}>
      <section className="counter-dialog level-calibration-dialog" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <header><div><span className="eyebrow">SET 3 · OPC UA</span><h2>Liquid level calibration</h2></div><button type="button" onClick={() => setOpen(false)} aria-label="Close"><X size={19}/></button></header>
        <div className="counter-dialog-body">
          <p>The sensor measures distance to the aluminium surface. Enter the raw millimetre readings that represent 0% and 100% for each furnace.</p>
          {(['C', 'D'] as const).map((code) => <fieldset key={code}>
            <legend>Furnace {code}</legend>
            <div className="calibration-fields">
              <label>0% sensor value (mm)<input type="number" value={value.furnaces[code].zeroPercentMm ?? ''} onChange={(event) => change(code, 'zeroPercentMm', event.target.value)} disabled={!canEdit}/></label>
              <label>100% sensor value (mm)<input type="number" value={value.furnaces[code].fullPercentMm ?? ''} onChange={(event) => change(code, 'fullPercentMm', event.target.value)} disabled={!canEdit}/></label>
            </div>
          </fieldset>)}
          {error && <p className="calibration-error">{error}</p>}
        </div>
        <footer><button type="button" className="cancel-counter" onClick={() => setOpen(false)}>Cancel</button><button type="button" className="save-counter" onClick={() => void save()} disabled={!canEdit || saving}><Save size={15}/>{saving ? 'Saving...' : 'Apply'}</button></footer>
      </section>
    </div>}
  </>;
}
