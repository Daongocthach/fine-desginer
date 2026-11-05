import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowLeft, Check, Factory, Gauge, Maximize2, PackagePlus, Thermometer, TriangleAlert, Wifi, WifiOff, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../../../scada_platform/frontend/src/auth/AuthContext';
import { StatusBadge } from '../../../../scada_platform/frontend/src/components/StatusBadge';
import { initialSandcoreSets, moldImageForProduct, sandcoreProducts as fallbackProducts } from '../data/sandcoreData';
import type { SandcoreMoldZone, SandcoreSet } from '../types/sandcore';
import type { MachineStatus, TemperaturePoint, TemperatureStatus } from '../../../../scada_platform/frontend/src/types/scada';

interface ApiResponse<T> {
  status: boolean;
  message?: string;
  data: T;
}

interface RealtimeMachine extends Record<string, unknown> {
  id: number;
  machine: string;
  connect: boolean;
  status_mc: string;
}

interface ProductRecord {
  id: number;
  product: string;
}

interface RunningProductRecord {
  setno: number;
  product: string;
}

interface ProductTemperatureConfig {
  product: string;
  total_temp: number;
  left: number;
  right: number;
}

interface MoldResponse {
  molds: Record<string, string>;
}

async function apiRequest<T>(token: string | null, url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.detail ?? 'SCADA data request failed');
  return payload as T;
}

function temperatureStatus(value: number | null): TemperatureStatus {
  if (value === null) return 'NO_DATA';
  return 'NORMAL';
}

function readTemperatures(record: RealtimeMachine | undefined, count: number, startPoint: number): TemperaturePoint[] {
  return Array.from({ length: count }, (_, index) => {
    const source = record?.[`temp${index + 1}`];
    const raw = source === null || source === undefined ? Number.NaN : Number(source);
    const value = Number.isFinite(raw) ? raw : null;
    const pointNumber = startPoint + index;
    return {
      id: `T${String(pointNumber).padStart(2, '0')}`,
      label: `T${String(pointNumber).padStart(2, '0')}`,
      value,
      status: temperatureStatus(value),
    };
  });
}

function normalizeMachineStatus(records: Array<RealtimeMachine | undefined>): MachineStatus {
  const values = records.map((record) => String(record?.status_mc ?? '').trim().toLowerCase());
  if (values.some((value) => value === 'alarm' || value === 'fault' || value === 'error')) return 'ALARM';
  if (values.some((value) => value === 'run' || value === 'running')) return 'RUNNING';
  return 'STOPPED';
}

function connectionStatus(records: Array<RealtimeMachine | undefined>): SandcoreSet['connection'] {
  const connected = records.filter((record) => record?.connect === true).length;
  if (connected === records.length && records.length > 0) return 'CONNECTED';
  if (connected > 0) return 'PARTIAL';
  return 'DISCONNECTED';
}

function mergeRealtime(
  current: SandcoreSet[],
  rows: RealtimeMachine[],
  configs: ProductTemperatureConfig[],
): SandcoreSet[] {
  // SQL rows currently use an uppercase `AL` suffix while the configured
  // display names retain `Al`. Match identifiers case-insensitively and keep
  // the configured spelling for presentation only.
  const machineKey = (name: string) => name.trim().toUpperCase();
  const byMachine = new Map(rows.map((row) => [machineKey(row.machine), row]));
  const byProduct = new Map(configs.map((config) => [config.product.trim().toUpperCase(), config]));
  return current.map((set) => {
    const productCode = set.productCode.trim().toUpperCase();
    const config = byProduct.get(productCode);
    if (!config) return set;
    const hasBothSides = config.left > 0 && config.right > 0;
    const compactA2512110 = productCode === 'A2512110' && hasBothSides;
    const visibleLeft = compactA2512110 ? Math.min(config.left, 9) : config.left;
    const visibleRight = compactA2512110 ? Math.min(config.right, 9) : config.right;
    const baseMachine = set.machineName;
    const records = hasBothSides
      ? [byMachine.get(machineKey(`${baseMachine}-L`)), byMachine.get(machineKey(`${baseMachine}-R`))]
      : [byMachine.get(machineKey(baseMachine))];
    let zones: SandcoreMoldZone[];
    if (!hasBothSides) {
      const count = config.right > 0 ? config.right : config.left;
      zones = [{
        id: 'FULL', label: 'MOLD TEMPERATURE',
        temperatures: readTemperatures(records[0], count, 1),
      }];
    } else {
      zones = [
        {
          id: 'LEFT', label: 'LEFT MOLD',
          temperatures: readTemperatures(records[0], visibleLeft, config.right + 1),
        },
        {
          id: 'RIGHT', label: 'RIGHT MOLD',
          temperatures: readTemperatures(records[1], visibleRight, 1),
        },
      ];
    }
    return {
      ...set,
      connection: connectionStatus(records),
      machineStatus: normalizeMachineStatus(records),
      zones,
    };
  });
}

function TemperatureCell({ point }: { point: TemperaturePoint }) {
  const className = point.status === 'NO_DATA'
    ? 'sandcore-temp no-data'
    : `sandcore-temp ${point.status.toLowerCase()}`;
  return <div className={className}>
    <span>{point.label}<small className="sandcore-temp-unit">°C</small></span>
    <strong>{point.value === null ? 'NO DATA' : point.value.toFixed(1)}</strong>
  </div>;
}

interface SetPanelProps {
  set: SandcoreSet;
  productOptions: string[];
  selectedProduct: string;
  applying: boolean;
  canWrite: boolean;
  onProductChange: (code: string) => void;
  onApply: () => void;
}

function SandcoreSetPanel({
  set, productOptions, selectedProduct, applying, canWrite, onProductChange, onApply,
}: SetPanelProps) {
  const [imageOpen, setImageOpen] = useState(false);
  const connected = set.connection === 'CONNECTED';
  const partial = set.connection === 'PARTIAL';
  const selectedMoldImage = moldImageForProduct(set.productCode, set.moldImage);
  const ConnectionIcon = connected || partial ? Wifi : WifiOff;

  useEffect(() => {
    if (!imageOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setImageOpen(false);
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [imageOpen]);
  const renderZone = (zone: SandcoreMoldZone) => {
    const firstPoint = zone.temperatures.at(0)?.label;
    const lastPoint = zone.temperatures.at(-1)?.label;
    const pointRange = zone.id !== 'FULL' && firstPoint && lastPoint
      ? ` - ${firstPoint}-${lastPoint}`
      : '';
    return <section key={zone.id} className={`sandcore-zone points-${zone.temperatures.length}`}>
      <div className="sandcore-zone-title">
        <span>{zone.label}{pointRange} ({'\u00B0C'})</span>
        <small><Thermometer/>{zone.temperatures.length} POINTS</small>
      </div>
      <div className="sandcore-temperature-grid">
        {zone.temperatures.map((point) => <TemperatureCell key={point.id} point={point}/>) }
      </div>
    </section>;
  };
  const moldPanel = <button type="button" className="sandcore-mold" onClick={() => setImageOpen(true)} aria-label={`Enlarge mold image for ${set.machineName}`}>
    <img src={selectedMoldImage} alt={`${selectedProduct || set.productCode} mold for ${set.name}`}/>
    <div className="mold-code"><span>INSTALLED MOLD</span><strong>{set.moldCode}</strong></div>
    <span className="mold-zoom-hint"><Maximize2 size={15}/> Enlarge</span>
  </button>;

  return <article className={`sandcore-set ${connected ? 'connected' : partial ? 'partial' : 'disconnected'} ${set.zones.length === 2 ? 'dual-zone' : ''}`}>
    <header className="sandcore-set-header">
      <div className="sandcore-set-identity">
        <span className="sandcore-set-number">{set.name}</span>
        <span className={`connection-label ${connected ? 'online' : partial ? 'partial' : 'offline'}`}><ConnectionIcon/>{set.connection}</span>
      </div>
      <div className="sandcore-machine-inline"><span>SAND CORE MACHINE</span><div className="sandcore-machine-name-row"><strong>{set.machineName}</strong><StatusBadge value={set.machineStatus}/></div></div>
      <label className="sandcore-product-select"><span>PRODUCT CODE</span><div className="sandcore-product-row">
        <select disabled={!canWrite || applying} aria-label={`${set.name} product code`} value={selectedProduct} onChange={(event) => onProductChange(event.target.value)}>
          {productOptions.map((code) => <option key={code}>{code}</option>)}
        </select>
        <button type="button" disabled={!canWrite || applying || !selectedProduct || selectedProduct === set.productCode} onClick={onApply}>{applying ? 'SAVING' : 'APPLY'}</button>
      </div></label>
    </header>

    {set.zones.length === 2
      ? <div className="sandcore-dual-layout">
          {renderZone(set.zones[0])}
          {moldPanel}
          {renderZone(set.zones[1])}
        </div>
      : <>
          {moldPanel}
          <div className="sandcore-zones zones-1">{set.zones.map(renderZone)}</div>
        </>}
    {imageOpen && <div className="mold-lightbox" role="presentation" onMouseDown={() => setImageOpen(false)}>
      <section role="dialog" aria-modal="true" aria-label={`${set.machineName} mold image`} onMouseDown={(event) => event.stopPropagation()}>
        <header><div><span>{set.machineName}</span><strong>{set.moldCode || '---'}</strong></div><button type="button" onClick={() => setImageOpen(false)} aria-label="Close enlarged mold image"><X size={22}/></button></header>
        <img src={selectedMoldImage} alt={`${selectedProduct || set.productCode} mold enlarged`}/>
      </section>
    </div>}
  </article>;
}

function SandcoreOverviewCard({ set, setNumber }: { set: SandcoreSet; setNumber: number }) {
  const connected = set.connection === 'CONNECTED';
  const partial = set.connection === 'PARTIAL';
  const pointCount = set.zones.reduce((total, zone) => total + zone.temperatures.length, 0);

  return <Link to={`/projects/sandcore/set-${setNumber}`} className={`set-card active-set sandcore-overview-set ${connected ? 'connected' : partial ? 'partial' : 'disconnected'}`}>
    <div className="set-card-top"><div><span className="eyebrow">PRODUCTION AREA</span><h2>{set.name}</h2></div><StatusBadge value={set.connection}/></div>
    <div className="sandcore-overview-facts">
      <div><span>PRODUCT CODE</span><strong>{set.productCode}</strong><small>Active product</small></div>
      <div><span>INSTALLED MOLD</span><strong>{set.moldCode || '---'}</strong><small>Current tooling</small></div>
    </div>
    <div className="overview-machines sandcore-overview-machine"><div><span>{set.machineName}</span><StatusBadge value={set.machineStatus}/><strong>{set.productCode}</strong><small>Mold: <b>{set.moldCode || '---'}</b> · Temperature points: <b>{pointCount}</b></small></div></div>
  </Link>;
}

export function SandcorePage() {
  const { hasPermission, token } = useAuth();
  const navigate = useNavigate();
  const { setId } = useParams();
  const [sets, setSets] = useState(initialSandcoreSets);
  const [products, setProducts] = useState(fallbackProducts);
  const [temperatureConfigs, setTemperatureConfigs] = useState<ProductTemperatureConfig[]>([]);
  const [pendingProducts, setPendingProducts] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialSandcoreSets.map((set) => [set.id, set.productCode])));
  const [newProduct, setNewProduct] = useState('');
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false);
  const [applyingSet, setApplyingSet] = useState<number | null>(null);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [appliedMessage, setAppliedMessage] = useState('');
  const [serviceError, setServiceError] = useState('');
  const [realtimeOnline, setRealtimeOnline] = useState(false);
  const canWrite = hasPermission('config.edit');

  const loadRealtime = useCallback(async () => {
    try {
      const response = await apiRequest<ApiResponse<RealtimeMachine[]>>(token, '/api/sandcore/realtime');
      setSets((current) => mergeRealtime(current, response.data, temperatureConfigs));
      setRealtimeOnline(true);
      setServiceError('');
    } catch (error) {
      setRealtimeOnline(false);
      setServiceError(error instanceof Error ? error.message : 'Realtime service unavailable');
    }
  }, [temperatureConfigs, token]);

  const loadTemperatureConfigs = useCallback(async () => {
    const response = await apiRequest<ApiResponse<ProductTemperatureConfig[]>>(
      token, '/api/sandcore/product-temperature-configs',
    );
    setTemperatureConfigs(response.data);
    return response.data;
  }, [token]);

  const loadProducts = useCallback(async () => {
    const response = await apiRequest<ApiResponse<ProductRecord[]>>(token, '/api/sandcore/products');
    const codes = [...new Set([
      ...fallbackProducts,
      ...response.data.map((item) => item.product.trim().toUpperCase()).filter(Boolean),
    ])];
    setProducts(codes);
  }, [token]);

  const loadRunningProducts = useCallback(async () => {
    const response = await apiRequest<ApiResponse<RunningProductRecord[]>>(token, '/api/sandcore/running-products');
    const bySet = new Map(response.data.map((item) => [item.setno, item.product.trim().toUpperCase()]));
    setSets((current) => current.map((set, index) => ({ ...set, productCode: bySet.get(index + 1) ?? set.productCode })));
    setPendingProducts((current) => ({
      ...current,
      ...Object.fromEntries(initialSandcoreSets.map((set, index) => [set.id, bySet.get(index + 1) ?? current[set.id] ?? set.productCode])),
    }));
  }, [token]);

  const loadMolds = useCallback(async () => {
    const names = initialSandcoreSets.map((set) => set.machineName);
    const response = await apiRequest<MoldResponse>(token, `/api/device-molds?names=${encodeURIComponent(names.join(','))}`);
    setSets((current) => current.map((set) => ({
      ...set,
      moldCode: response.molds[set.machineName] ?? set.moldCode,
    })));
  }, [token]);

  useEffect(() => {
    void loadRealtime();
    const timer = window.setInterval(() => void loadRealtime(), 2000);
    return () => window.clearInterval(timer);
  }, [loadRealtime]);

  useEffect(() => {
    Promise.all([loadProducts(), loadRunningProducts(), loadTemperatureConfigs()]).catch((error) => {
      setServiceError(error instanceof Error ? error.message : 'Product service unavailable');
    });
  }, [loadProducts, loadRunningProducts, loadTemperatureConfigs]);

  useEffect(() => {
    void loadMolds().catch(() => undefined);
    const timer = window.setInterval(() => void loadMolds().catch(() => undefined), 30000);
    return () => window.clearInterval(timer);
  }, [loadMolds]);

  const productOptions = useMemo(() => [...new Set([
    ...products,
    ...sets.map((set) => set.productCode),
    ...Object.values(pendingProducts),
  ].filter(Boolean))], [pendingProducts, products, sets]);

  const normalizedNewProduct = newProduct.trim().toUpperCase();
  const productAlreadyExists = productOptions.includes(normalizedNewProduct);
  const selectedSetNumber = setId ? Number(setId.replace(/^set-/, '')) : null;
  const selectedSet = selectedSetNumber && selectedSetNumber >= 1 && selectedSetNumber <= sets.length
    ? sets[selectedSetNumber - 1]
    : null;
  const connectedCount = sets.filter((set) => set.connection === 'CONNECTED').length;
  const runningCount = sets.filter((set) => set.machineStatus === 'RUNNING').length;
  const alarmCount = sets.filter((set) => set.machineStatus === 'ALARM').length;

  function showSuccess(message: string) {
    setAppliedMessage(message);
    window.setTimeout(() => setAppliedMessage(''), 3000);
  }

  async function applySetProduct(setno: number) {
    const set = sets[setno - 1];
    const product = pendingProducts[set.id];
    setApplyingSet(setno);
    setServiceError('');
    try {
      const configs = await loadTemperatureConfigs();
      if (!configs.some((config) => config.product.trim().toUpperCase() === product)) {
        throw new Error(`${product} has no temperature configuration`);
      }
      await apiRequest(token, '/api/sandcore/product-settings', {
        method: 'POST', body: JSON.stringify({ setno, product }),
      });
      await loadRunningProducts();
      await loadRealtime();
      showSuccess(`${product} applied to Set ${setno}`);
    } catch (error) {
      setServiceError(error instanceof Error ? error.message : 'Unable to apply product');
    } finally {
      setApplyingSet(null);
    }
  }

  async function addProduct() {
    const product = newProduct.trim().toUpperCase();
    if (!product) return;
    setIsAddingProduct(true);
    setServiceError('');
    try {
      await apiRequest(token, '/api/sandcore/products', {
        method: 'POST', body: JSON.stringify({ product }),
      });
      await loadProducts();
      setNewProduct('');
      setIsProductDialogOpen(false);
      showSuccess(`${product} added to product list; running sets unchanged`);
    } catch (error) {
      setServiceError(error instanceof Error ? error.message : 'Unable to add product');
    } finally {
      setIsAddingProduct(false);
    }
  }

  return <div className={`sandcore-industrial ${selectedSet ? 'sandcore-detail-page' : 'sandcore-overview-page'}`}>
    <div className="page-title sandcore-title">
      <div className="sandcore-title-copy">
        {selectedSet && <button type="button" className="sandcore-back-button" onClick={() => navigate('/projects/sandcore')}><ArrowLeft/> Overview</button>}
        <div><span className="eyebrow">WORKSHOP 9 / SANDCORE</span><h1>{selectedSet ? selectedSet.name : 'Sandcore Overview'}</h1>{!selectedSet && <p>Machine state · active product · installed mold</p>}</div>
      </div>
      <div className="sandcore-title-actions">
        {appliedMessage && <span className="master-applied"><Check/> {appliedMessage}</span>}
        {serviceError && <span className="sandcore-service-error" title={serviceError}><TriangleAlert/> DATA SERVICE ERROR</span>}
        <button type="button" className="add-product-button" disabled={!canWrite} onClick={() => { setNewProduct(''); setIsProductDialogOpen(true); }}><PackagePlus/><span>Add Product</span></button>
        <div className={`live-pill ${realtimeOnline ? '' : 'offline'}`}><i/> {realtimeOnline ? 'LIVE MONITORING' : 'DATA OFFLINE'}</div>
      </div>
    </div>

    {!setId && <section className="summary-strip">
      <div><Factory/><span>Connected sets</span><strong>{connectedCount} / 4</strong></div>
      <div><Activity/><span>Running machines</span><strong>{runningCount} / 4</strong></div>
      <div><Thermometer/><span>Temperature sets</span><strong>4</strong></div>
      <div><Gauge/><span>Active alarms</span><strong>{alarmCount}</strong></div>
    </section>}

    {setId && !selectedSet
      ? <section className="sandcore-not-found"><h2>Set not found</h2><button type="button" onClick={() => navigate('/projects/sandcore')}>Return to overview</button></section>
      : selectedSet
        ? <section className="sandcore-set-grid sandcore-detail-grid"><SandcoreSetPanel
            set={selectedSet}
            productOptions={productOptions}
            selectedProduct={pendingProducts[selectedSet.id] ?? selectedSet.productCode}
            applying={applyingSet === selectedSetNumber}
            canWrite={canWrite}
            onProductChange={(product) => setPendingProducts((current) => ({ ...current, [selectedSet.id]: product }))}
            onApply={() => void applySetProduct(selectedSetNumber!)}
          /></section>
        : <section className="sets-grid sandcore-casting-overview-grid">
            {sets.map((set, index) => <SandcoreOverviewCard key={set.id} set={set} setNumber={index + 1}/>)}
          </section>}

    {isProductDialogOpen && <div className="editor-backdrop master-backdrop" role="presentation" onMouseDown={() => setIsProductDialogOpen(false)}>
      <section className="master-product-dialog product-add-dialog" role="dialog" aria-modal="true" aria-labelledby="product-add-title" onMouseDown={(event) => event.stopPropagation()}>
        <header><div><span className="eyebrow">PRODUCT MASTER DATA</span><h2 id="product-add-title">Add New Product</h2></div><button type="button" className="icon-action" title="Close" onClick={() => setIsProductDialogOpen(false)}><X/></button></header>
        <div className="master-product-body">
          <p>Enter a product code to add it to the selection list.</p>
          <label><span>New product code</span><input className="product-code-input" autoFocus value={newProduct} onChange={(event) => setNewProduct(event.target.value.toUpperCase())} onKeyDown={(event) => { if (event.key === 'Enter' && normalizedNewProduct && !productAlreadyExists && !isAddingProduct) void addProduct(); }} placeholder="Example: A2002041"/>{productAlreadyExists && <small className="product-exists-note">This product code already exists.</small>}</label>
          <section className="product-catalog" aria-labelledby="product-catalog-title">
            <div className="product-catalog-title"><h3 id="product-catalog-title">Existing product codes</h3><span>{productOptions.length} products</span></div>
            <div className="product-catalog-table-wrap"><table><thead><tr><th>No.</th><th>Product code</th><th>Running sets</th></tr></thead><tbody>{productOptions.map((code, index) => { const usage = sets.filter((set) => set.productCode === code).length; return <tr key={code}><td>{index + 1}</td><td><strong>{code}</strong></td><td>{usage > 0 ? `${usage} set${usage > 1 ? 's' : ''}` : 'Not in use'}</td></tr>; })}</tbody></table></div>
          </section>
        </div>
        <footer><button type="button" className="secondary-action" onClick={() => setIsProductDialogOpen(false)}>Cancel</button><button type="button" className="primary-action" disabled={isAddingProduct || !normalizedNewProduct || productAlreadyExists} onClick={() => void addProduct()}><Check/>{isAddingProduct ? 'Applying...' : 'Apply'}</button></footer>
      </section>
    </div>}
  </div>;
}
