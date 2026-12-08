import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Boxes,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Filter,
  GitMerge,
  Loader2,
  PackageCheck,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Upload,
  Wrench,
  X,
  XCircle,
  Zap
} from 'lucide-react';

function useAnimatedNumber(target, duration = 450) {
  const [display, setDisplay] = useState(Number(target) || 0);
  const prevRef = useRef(Number(target) || 0);

  useEffect(() => {
    const end = Number(target) || 0;
    const start = prevRef.current;
    if (start === end) return;

    let frameId;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (end - start) * eased);
      setDisplay(current);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration]);

  return display;
}

function KpiCard({ title, value, subtitle, icon: Icon, accent }) {
  const animated = useAnimatedNumber(value);
  const styles = {
    emerald: {
      glow: 'from-emerald-500/15 via-emerald-500/5 to-transparent',
      border: 'border-emerald-500/20 hover:border-emerald-400/40',
      iconBg: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30',
      text: 'text-emerald-300'
    },
    sky: {
      glow: 'from-sky-500/15 via-sky-500/5 to-transparent',
      border: 'border-sky-500/20 hover:border-sky-400/40',
      iconBg: 'bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30',
      text: 'text-sky-300'
    },
    violet: {
      glow: 'from-violet-500/15 via-violet-500/5 to-transparent',
      border: 'border-violet-500/20 hover:border-violet-400/40',
      iconBg: 'bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30',
      text: 'text-violet-300'
    },
    rose: {
      glow: 'from-rose-500/15 via-rose-500/5 to-transparent',
      border: 'border-rose-500/20 hover:border-rose-400/40',
      iconBg: 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30',
      text: 'text-rose-300'
    }
  }[accent];

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border ${styles.border} bg-white/[0.03] p-5 backdrop-blur-xl transition-all duration-300`}
    >
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${styles.glow} opacity-80`} />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-white">
            {animated.toLocaleString()}
          </p>
          <p className={`mt-1.5 text-xs ${styles.text}`}>{subtitle}</p>
        </div>
        <div className={`rounded-xl p-2.5 ${styles.iconBg}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function StockBadge({ stock }) {
  if (stock === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 font-mono text-xs font-medium text-rose-300">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
        0 · OUT OF STOCK
      </span>
    );
  }
  if (stock === 1) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
        </span>
        1 · LAST UNIT
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-medium text-emerald-300">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      {stock} in stock
    </span>
  );
}

function OutcomeBadge({ outcome }) {
  const map = {
    REJECTED: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
    MERGED: 'border-violet-500/30 bg-violet-500/15 text-violet-300',
    CORRECTED_AND_IMPORTED: 'border-sky-500/30 bg-sky-500/15 text-sky-300',
    IMPORTED_UNCHANGED: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
  };
  const labelMap = {
    REJECTED: 'SYNC FAILED',
    MERGED: 'MERGED',
    CORRECTED_AND_IMPORTED: 'CORRECTED',
    IMPORTED_UNCHANGED: 'CLEAN'
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
        map[outcome] || 'border-slate-700 bg-slate-800 text-slate-300'
      }`}
    >
      {labelMap[outcome] || outcome}
    </span>
  );
}

export default function App() {
  const [dashboard, setDashboard] = useState({
    dbConnected: false,
    products: [],
    latestBatch: null,
    exceptions: [],
    orders: []
  });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [racing, setRacing] = useState(false);
  const [activeTab, setActiveTab] = useState('stock');
  const [banner, setBanner] = useState(null);

  // Stock tab controls
  const [stockSearch, setStockSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('ALL');

  // Exceptions tab controls
  const [exceptionFilter, setExceptionFilter] = useState('ALL');
  const [exceptionSearch, setExceptionSearch] = useState('');
  const [hideResolved, setHideResolved] = useState(false);
  const [resolvingId, setResolvingId] = useState(null);

  // Race result banner state
  const [lastRaceResult, setLastRaceResult] = useState(null);

  // Order modal state
  const [orderTarget, setOrderTarget] = useState(null);
  const [buyerName, setBuyerName] = useState('Acme Industrial Supply');
  const [orderQty, setOrderQty] = useState(1);
  const [placingOrder, setPlacingOrder] = useState(false);

  const fileInputRef = useRef(null);

  const fetchDashboard = async () => {
    try {
      const res = await fetch('/api/dashboard');
      const data = await res.json();
      if (!res.ok) {
        setDashboard((prev) => ({ ...prev, dbConnected: false }));
        setBanner({
          type: 'error',
          title: 'MySQL Connection Issue',
          message: data.error || 'Unable to reach /api/dashboard'
        });
      } else {
        setDashboard(data);
      }
    } catch (err) {
      setDashboard((prev) => ({ ...prev, dbConnected: false }));
      setBanner({
        type: 'error',
        title: 'API Unreachable',
        message: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handleSyncCsv = async (file = null) => {
    setSyncing(true);
    setBanner(null);
    try {
      let res;
      if (file) {
        const formData = new FormData();
        formData.append('file', file);
        res = await fetch('/api/import', { method: 'POST', body: formData });
      } else {
        res = await fetch('/api/import', { method: 'POST' });
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'CSV sync failed');
      }
      setBanner({
        type: 'success',
        title: `Synced ${data.total_rows} rows from ${data.filename}`,
        message: `${data.imported_unchanged} clean · ${data.corrected_and_imported} corrected · ${data.merged} merged · ${data.rejected} rejected`
      });
      await fetchDashboard();
    } catch (err) {
      setBanner({
        type: 'error',
        title: 'CSV Sync Failed',
        message: err.message
      });
    } finally {
      setSyncing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleTriggerRace = async () => {
    setRacing(true);
    setBanner(null);
    try {
      const res = await fetch('/api/simulate-race', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Race simulation failed');
      }
      setLastRaceResult(data);
      setActiveTab('orders');
      const confirmed = data.results.filter((r) => r.statusCode === 201).length;
      const blocked = data.results.filter((r) => r.statusCode === 409).length;
      setBanner({
        type: 'success',
        title: `Last-Unit Concurrency Lock Verified on SKU "${data.sku}"`,
        message: `2 simultaneous requests fired at stock=1 -> ${confirmed} CONFIRMED (201), ${blocked} BLOCKED (409), final DB stock=${data.final_stock}`
      });
      await fetchDashboard();
    } catch (err) {
      setBanner({
        type: 'error',
        title: 'Race Simulation Failed',
        message: err.message
      });
    } finally {
      setRacing(false);
    }
  };

  const handleResolveException = async (id) => {
    setResolvingId(id);
    try {
      const res = await fetch(`/api/exceptions/${id}/resolve`, { method: 'PATCH' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to resolve exception');
      }
      setDashboard((prev) => ({
        ...prev,
        exceptions: prev.exceptions.map((item) => (item.id === id ? { ...item, resolved: true } : item))
      }));
    } catch (err) {
      setBanner({
        type: 'error',
        title: 'Resolve Failed',
        message: err.message
      });
    } finally {
      setResolvingId(null);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!orderTarget) return;
    setPlacingOrder(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyer_name: buyerName,
          sku: orderTarget.sku,
          quantity: Number(orderQty)
        })
      });
      const data = await res.json();
      if (res.status === 201) {
        setBanner({
          type: 'success',
          title: `Order #${data.order_id} Confirmed (201)`,
          message: `${data.quantity} unit(s) of SKU "${data.sku}" reserved for ${data.buyer_name}. Remaining stock: ${data.remaining_stock}.`
        });
      } else if (res.status === 409) {
        setBanner({
          type: 'warning',
          title: `Order Blocked — Out of Stock (409)`,
          message: data.error || `Insufficient stock for SKU "${orderTarget.sku}".`
        });
      } else {
        throw new Error(data.error || 'Order request failed');
      }
      setOrderTarget(null);
      await fetchDashboard();
    } catch (err) {
      setBanner({
        type: 'error',
        title: 'Order Error',
        message: err.message
      });
    } finally {
      setPlacingOrder(false);
    }
  };

  const batch = dashboard.latestBatch;
  const unchangedCount = batch?.imported_unchanged ?? 0;
  const correctedCount = batch?.corrected_and_imported ?? 0;
  const mergedCount = batch?.merged ?? 0;
  const rejectedCount = batch?.rejected ?? 0;
  const totalCount = batch?.total_rows ?? 0;
  const balancedSum = unchangedCount + correctedCount + mergedCount + rejectedCount;
  const isBalanced = totalCount > 0 && balancedSum === totalCount;

  const filteredProducts = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return dashboard.products.filter((p) => {
      if (stockFilter === 'LEADING_ZERO' && !/^0\d+/.test(p.sku)) return false;
      if (stockFilter === 'LAST_UNIT' && p.stock !== 1) return false;
      if (stockFilter === 'OUT_OF_STOCK' && p.stock !== 0) return false;
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [dashboard.products, stockSearch, stockFilter]);

  const filteredExceptions = useMemo(() => {
    const q = exceptionSearch.trim().toLowerCase();
    return dashboard.exceptions.filter((ex) => {
      if (exceptionFilter !== 'ALL' && ex.outcome !== exceptionFilter) return false;
      if (hideResolved && ex.resolved) return false;
      if (!q) return true;
      return (
        (ex.raw_sku || '').toLowerCase().includes(q) ||
        (ex.final_sku || '').toLowerCase().includes(q) ||
        (ex.reason || '').toLowerCase().includes(q) ||
        String(ex.row_number).includes(q)
      );
    });
  }, [dashboard.exceptions, exceptionFilter, exceptionSearch, hideResolved]);

  const orderStats = useMemo(() => {
    const confirmed = dashboard.orders.filter((o) => o.status === 'CONFIRMED').length;
    const failed = dashboard.orders.filter((o) => o.status === 'FAILED_OUT_OF_STOCK').length;
    return { confirmed, failed };
  }, [dashboard.orders]);

  const unresolvedCount = useMemo(
    () => dashboard.exceptions.filter((e) => !e.resolved && e.outcome === 'REJECTED').length,
    [dashboard.exceptions]
  );

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#06080d] text-slate-100">
      {/* Subtle Linear/Vercel ambient radial glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full bg-indigo-600/15 blur-[130px]" />
        <div className="absolute -top-24 right-1/4 h-[420px] w-[420px] rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="absolute bottom-0 left-1/2 h-[360px] w-[600px] -translate-x-1/2 rounded-full bg-sky-500/5 blur-[140px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Header Bar */}
        <header className="flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-xl lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/25 to-emerald-500/25 ring-1 ring-white/15">
              <Boxes className="h-6 w-6 text-indigo-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
                  Legacy Inventory Sync &amp; Order Portal
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    dashboard.dbConnected
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      dashboard.dbConnected ? 'animate-pulse bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  <Database className="h-3 w-3" />
                  {dashboard.dbConnected ? 'MySQL Connected' : 'MySQL Disconnected'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                VARCHAR SKU preservation · 500-row legacy CSV reconciliation · Pessimistic{' '}
                <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-indigo-300">
                  SELECT ... FOR UPDATE
                </code>{' '}
                locking
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleSyncCsv(file);
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={syncing}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.08] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-slate-300" />
              Upload CSV
            </button>

            <button
              type="button"
              onClick={() => handleSyncCsv(null)}
              disabled={syncing}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:brightness-110 disabled:opacity-50"
            >
              {syncing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              {syncing ? 'Syncing 500 Rows...' : 'Run 500-Row CSV Sync'}
            </button>

            <button
              type="button"
              onClick={handleTriggerRace}
              disabled={racing}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200 shadow-lg shadow-amber-500/10 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              {racing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4 text-amber-300" />}
              {racing ? 'Simulating Concurrency...' : 'Trigger Last-Unit Race Test'}
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {banner && (
          <div
            className={`mt-4 flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-sm backdrop-blur-xl transition-all ${
              banner.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : banner.type === 'warning'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            <div className="flex items-start gap-3">
              {banner.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : banner.type === 'warning' ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <div>
                <p className="font-medium">{banner.title}</p>
                <p className="mt-0.5 text-xs opacity-90">{banner.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="rounded-lg p-1 opacity-70 transition hover:bg-white/10 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Reconciliation Bar & KPI Cards */}
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Activity className="h-3.5 w-3.5 text-indigo-400" />
              <span>
                {batch
                  ? `Latest Batch #${batch.batch_id} (${batch.filename}) · ${new Date(
                      batch.created_at
                    ).toLocaleString()}`
                  : 'No CSV sync batch recorded yet — click "Run 500-Row CSV Sync" to begin'}
              </span>
            </div>

            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs font-medium ${
                isBalanced
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-white/10 bg-white/[0.04] text-slate-400'
              }`}
            >
              {isBalanced ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-slate-400" />
              )}
              {totalCount > 0
                ? `${balancedSum} / ${totalCount} Balanced`
                : '0 / 500 Awaiting Sync'}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Imported Unchanged"
              value={unchangedCount}
              subtitle="Clean SKUs & integer stock"
              icon={PackageCheck}
              accent="emerald"
            />
            <KpiCard
              title="Corrected & Imported"
              value={correctedCount}
              subtitle="Trimmed SKUs, parsed units/words"
              icon={Wrench}
              accent="sky"
            />
            <KpiCard
              title="Merged Duplicates"
              value={mergedCount}
              subtitle="Exact string match stock rollup"
              icon={GitMerge}
              accent="violet"
            />
            <KpiCard
              title="Rejected / Sync Failed"
              value={rejectedCount}
              subtitle={`${unresolvedCount} unresolved exceptions`}
              icon={ShieldAlert}
              accent="rose"
            />
          </div>
        </section>

        {/* Navigation Tabs */}
        <section className="mt-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('stock')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  activeTab === 'stock'
                    ? 'bg-white/[0.1] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Boxes className="h-3.5 w-3.5 text-indigo-400" />
                Live B2B Stock Portal
                <span className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                  {dashboard.products.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('exceptions')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  activeTab === 'exceptions'
                    ? 'bg-white/[0.1] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                Warehouse Exception Queue
                <span className="rounded-md bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] text-rose-300">
                  {dashboard.exceptions.filter((e) => !e.resolved).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  activeTab === 'orders'
                    ? 'bg-white/[0.1] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-400" />
                Concurrency &amp; Order Audit Log
                <span className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                  {dashboard.orders.length}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={fetchDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/[0.07]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {/* Tab 1: Live B2B Stock Portal */}
          {activeTab === 'stock' && (
            <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-xl">
              <div className="flex flex-col gap-3 border-b border-white/[0.08] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Search SKU (try 00124 or 124), product name, category..."
                    className="w-full rounded-xl border border-white/10 bg-[#0b0f17] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/40"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'ALL', label: 'All SKUs' },
                    { id: 'LEADING_ZERO', label: 'Leading-Zero SKUs' },
                    { id: 'LAST_UNIT', label: 'Last Unit (1)' },
                    { id: 'OUT_OF_STOCK', label: 'Out of Stock (0)' }
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStockFilter(pill.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        stockFilter === pill.id
                          ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200'
                          : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3 font-medium">SKU (VARCHAR)</th>
                      <th className="px-4 py-3 font-medium">Product Name</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium">Available Stock</th>
                      <th className="px-4 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredProducts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                          {dashboard.products.length === 0
                            ? 'Inventory is empty. Click "Run 500-Row CSV Sync" to import supplier data.'
                            : 'No products match your search or filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredProducts.map((item) => {
                        const hasLeadingZero = /^0\d+/.test(item.sku);
                        const isPair124 = item.sku === '00124' || item.sku === '124';
                        return (
                          <tr key={item.sku} className="transition hover:bg-white/[0.03]">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${
                                    hasLeadingZero
                                      ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200'
                                      : 'border-white/10 bg-white/[0.05] text-slate-200'
                                  }`}
                                >
                                  {item.sku}
                                </span>
                                {isPair124 && (
                                  <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                                    {item.sku === '00124' ? 'VARCHAR ≠ 124' : 'VARCHAR ≠ 00124'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-100">{item.name}</td>
                            <td className="px-4 py-3 text-slate-400">
                              <span className="rounded-md bg-white/[0.04] px-2 py-0.5 text-[11px]">
                                {item.category}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <StockBadge stock={item.stock} />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderTarget(item);
                                  setOrderQty(1);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:border-indigo-400/40 hover:bg-indigo-500/20"
                              >
                                <ShoppingCart className="h-3.5 w-3.5 text-indigo-300" />
                                Place Order
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 2: Warehouse Exception Queue */}
          {activeTab === 'exceptions' && (
            <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-xl">
              <div className="flex flex-col gap-3 border-b border-white/[0.08] p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Filter className="mr-1 h-3.5 w-3.5 text-slate-400" />
                  {[
                    { id: 'ALL', label: 'All Exceptions' },
                    { id: 'REJECTED', label: 'REJECTED (Sync Failed)' },
                    { id: 'MERGED', label: 'MERGED' },
                    { id: 'CORRECTED_AND_IMPORTED', label: 'CORRECTED' }
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setExceptionFilter(pill.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        exceptionFilter === pill.id
                          ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200'
                          : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                    <input
                      type="checkbox"
                      checked={hideResolved}
                      onChange={(e) => setHideResolved(e.target.checked)}
                      className="rounded border-white/20 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
                    />
                    Hide resolved
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={exceptionSearch}
                      onChange={(e) => setExceptionSearch(e.target.value)}
                      placeholder="Filter SKU, row #, reason..."
                      className="rounded-xl border border-white/10 bg-[#0b0f17] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500/50"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3 font-medium">Row #</th>
                      <th className="px-4 py-3 font-medium">Outcome</th>
                      <th className="px-4 py-3 font-medium">Raw SKU</th>
                      <th className="px-4 py-3 font-medium">Raw Qty</th>
                      <th className="px-4 py-3 font-medium">Merged Into</th>
                      <th className="px-4 py-3 font-medium">Diagnostic Reason</th>
                      <th className="px-4 py-3 text-right font-medium">Resolution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredExceptions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                          No exceptions found for the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredExceptions.map((ex) => (
                        <tr key={ex.id} className="transition hover:bg-white/[0.03]">
                          <td className="px-4 py-3 font-mono text-slate-400">#{ex.row_number}</td>
                          <td className="px-4 py-3">
                            <OutcomeBadge outcome={ex.outcome} />
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-200">
                            {ex.raw_sku === '' || ex.raw_sku === '   ' ? (
                              <span className="italic text-rose-400">(blank)</span>
                            ) : (
                              `"${ex.raw_sku}"`
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-300">
                            {ex.raw_qty === '' ? (
                              <span className="italic text-rose-400">(empty)</span>
                            ) : (
                              `"${ex.raw_qty}"`
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {ex.merged_into_sku ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 font-mono text-[11px] text-violet-200">
                                <GitMerge className="h-3 w-3" />
                                {ex.merged_into_sku}
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="max-w-md px-4 py-3 text-slate-300">{ex.reason}</td>
                          <td className="px-4 py-3 text-right">
                            {ex.resolved ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Resolved
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleResolveException(ex.id)}
                                disabled={resolvingId === ex.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-emerald-400/40 hover:bg-emerald-500/15 hover:text-emerald-200 disabled:opacity-50"
                              >
                                {resolvingId === ex.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                Resolve Exception
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Concurrency & Order Audit Log */}
          {activeTab === 'orders' && (
            <div className="mt-4 space-y-4">
              {lastRaceResult && (
                <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-r from-amber-500/10 via-indigo-500/5 to-emerald-500/10 p-4 backdrop-blur-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap className="h-4 w-4 text-amber-300" />
                      <h3 className="text-sm font-semibold text-white">
                        Latest Simultaneous Last-Unit Race Test (SKU: {lastRaceResult.sku})
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-slate-300">
                      Initial Stock: {lastRaceResult.initial_stock} → Final DB Stock:{' '}
                      <strong className="text-emerald-300">{lastRaceResult.final_stock}</strong>
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {lastRaceResult.results.map((r, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl border p-3 ${
                          r.statusCode === 201
                            ? 'border-emerald-500/30 bg-emerald-500/10'
                            : 'border-rose-500/30 bg-rose-500/10'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-white">{r.buyer_name}</span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              r.statusCode === 201
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            HTTP {r.statusCode} · {r.status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-300">
                          {r.statusCode === 201
                            ? `Order #${r.order_id} committed first; remaining stock = ${r.remaining_stock}.`
                            : `Order #${r.order_id} locked behind first transaction and safely rejected (oversell prevented).`}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] p-4">
                  <div className="flex items-center gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <strong className="font-mono">{orderStats.confirmed}</strong> Confirmed
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-rose-300">
                      <XCircle className="h-3.5 w-3.5" />
                      <strong className="font-mono">{orderStats.failed}</strong> Blocked (Out of Stock)
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Every order executes inside a MySQL transaction with{' '}
                    <code className="font-mono text-indigo-300">FOR UPDATE</code> row locking.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-3 font-medium">Order ID</th>
                        <th className="px-4 py-3 font-medium">Buyer</th>
                        <th className="px-4 py-3 font-medium">SKU</th>
                        <th className="px-4 py-3 font-medium">Qty</th>
                        <th className="px-4 py-3 font-medium">Outcome Status</th>
                        <th className="px-4 py-3 font-medium">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {dashboard.orders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                            No orders placed yet. Place an order from the Stock Portal or click
                            &ldquo;Trigger Last-Unit Race Test&rdquo;.
                          </td>
                        </tr>
                      ) : (
                        dashboard.orders.map((order) => (
                          <tr key={order.order_id} className="transition hover:bg-white/[0.03]">
                            <td className="px-4 py-3 font-mono text-slate-400">#{order.order_id}</td>
                            <td className="px-4 py-3 font-medium text-slate-100">{order.buyer_name}</td>
                            <td className="px-4 py-3">
                              <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-xs text-indigo-200">
                                {order.sku}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-200">{order.quantity}</td>
                            <td className="px-4 py-3">
                              {order.status === 'CONFIRMED' ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  CONFIRMED (201)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-rose-300">
                                  <XCircle className="h-3 w-3" />
                                  FAILED_OUT_OF_STOCK (409)
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-400">
                              {new Date(order.created_at).toLocaleString()}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Quick Place Order Modal */}
      {orderTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0d121d] p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-white">Place B2B Order</h3>
                <p className="mt-1 text-xs text-slate-400">
                  SKU{' '}
                  <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-indigo-200">
                    {orderTarget.sku}
                  </span>{' '}
                  · {orderTarget.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrderTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Buyer Name</label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#06080d] px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-300">Quantity</label>
                  <span className="font-mono text-slate-400">Available: {orderTarget.stock}</span>
                </div>
                <input
                  type="number"
                  min={1}
                  required
                  value={orderQty}
                  onChange={(e) => setOrderQty(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#06080d] px-3 py-2 font-mono text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOrderTarget(null)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={placingOrder}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
                >
                  {placingOrder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Atomic Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
