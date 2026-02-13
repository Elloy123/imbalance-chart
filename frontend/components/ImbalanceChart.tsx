import React, { useEffect, useRef, useCallback, useState } from 'react'
import { createChart } from 'lightweight-charts'
import type { IChartApi, ISeriesApi, Time } from 'lightweight-charts'
import type { ClusterData, ClusterConfig, ClusterStats, SymbolPreset } from '../types'
import type { ClusterCalculator } from '../utils/clusterCalculator'

const SYMBOLS: SymbolPreset[] = [
  { name: 'EURUSD', label: 'EUR/USD', priceLevelSize: 0.0001, digits: 5, deltaThreshold: 300 },
  { name: 'XAUUSD', label: 'XAU/USD', priceLevelSize: 0.5, digits: 2, deltaThreshold: 500 },
  { name: 'USTEC',  label: 'USTEC',   priceLevelSize: 1.0, digits: 2, deltaThreshold: 400 },
]

interface Props {
  height?: number; symbol: string; clusters: ClusterData[]; currentCluster: ClusterData | null
  config: ClusterConfig; stats: ClusterStats; isLive: boolean; isLoadingHistory: boolean
  fitRequestId: number  // <-- NOVO: incrementa quando precisa auto-fit
  onToggleLive: () => void; onReset: () => void; onUpdateConfig: (c: Partial<ClusterConfig>) => void
  getCalculator: () => ClusterCalculator; onLoadHistory: (hours: number) => void
  onSelectCluster: (c: ClusterData | null) => void; selectedCluster: ClusterData | null
  onSwitchSymbol: (sym: SymbolPreset) => void
}

export const ImbalanceChart: React.FC<Props> = ({
  height = 550, symbol, clusters, currentCluster, config, stats,
  isLive, isLoadingHistory, fitRequestId,
  onToggleLive, onReset, onUpdateConfig,
  getCalculator, onLoadHistory, onSelectCluster, selectedCluster, onSwitchSymbol,
}) => {
  const chartBoxRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const [showFP, setShowFP] = useState(true)
  const [showVol, setShowVol] = useState(true)
  const rafRef = useRef<number>(0)
  const lastFitRef = useRef(0)

  const preset = SYMBOLS.find(s => s.name === symbol) || SYMBOLS[0]
  const digits = preset.digits

  // INIT CHART
  useEffect(() => {
    if (!chartBoxRef.current) return
    const chart = createChart(chartBoxRef.current, {
      layout: { background: { color: '#0b0e14' }, textColor: '#787b86', fontSize: 11, fontFamily: 'Consolas,monospace' },
      grid: { vertLines: { color: '#1c1f2b' }, horzLines: { color: '#1c1f2b' } },
      crosshair: { mode: 0, vertLine: { color: '#555', labelBackgroundColor: '#363a45' }, horzLine: { color: '#555', labelBackgroundColor: '#363a45' } },
      rightPriceScale: { borderColor: '#2B2B43', scaleMargins: { top: 0.02, bottom: 0.22 } },
      timeScale: { borderColor: '#2B2B43', timeVisible: true, secondsVisible: true, rightOffset: 5 },
    })
    const candle = chart.addCandlestickSeries({
      upColor: '#089981', downColor: '#f23645', borderUpColor: '#089981', borderDownColor: '#f23645',
      wickUpColor: '#089981', wickDownColor: '#f23645',
      priceFormat: { type: 'price', precision: digits, minMove: Math.pow(10, -digits) },
    })
    const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol' })
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })

    chart.subscribeCrosshairMove((p) => {
      if (!p.time) return
      const t = p.time as number
      const calc = getCalculator()
      const tmap = calc.getTimeMap()
      for (const c of calc.getAllClustersForChart()) {
        const ct = tmap.get(c.id)
        if (ct && Math.abs(ct - t) <= 1) { onSelectCluster(c); break }
      }
    })
    chart.timeScale().subscribeVisibleTimeRangeChange(() => queueDraw())
    chart.timeScale().subscribeSizeChange(() => queueDraw())

    chartRef.current = chart; candleRef.current = candle; volRef.current = vol
    const onResize = () => {
      if (chartBoxRef.current) {
        chart.applyOptions({ width: chartBoxRef.current.clientWidth, height: chartBoxRef.current.clientHeight })
        resizeCanvas(); queueDraw()
      }
    }
    window.addEventListener('resize', onResize); onResize()
    return () => { window.removeEventListener('resize', onResize); chart.remove() }
  }, [])

  // Update price format when symbol changes
  useEffect(() => {
    if (candleRef.current) {
      candleRef.current.applyOptions({
        priceFormat: { type: 'price', precision: digits, minMove: Math.pow(10, -digits) },
      })
    }
  }, [digits])

  // ===== AUTO-FIT: quando fitRequestId muda, encaixar tudo =====
  useEffect(() => {
    if (fitRequestId > 0 && fitRequestId !== lastFitRef.current) {
      lastFitRef.current = fitRequestId
      // Delay para os dados serem processados primeiro
      setTimeout(() => {
        if (chartRef.current) {
          console.log('📐 Auto-fit chart')
          chartRef.current.timeScale().fitContent()
        }
      }, 100)
    }
  }, [fitRequestId])

  // UPDATE DATA (includes forming cluster)
  useEffect(() => {
    if (!candleRef.current || !volRef.current) return
    const calc = getCalculator()
    const cd = calc.getCandlestickData()
    const vd = calc.getVolumeData()
    if (cd.length === 0) return
    try {
      candleRef.current.setData(cd as any)
      volRef.current.setData(vd as any)
      // Scroll to right only if live
      if (isLive && chartRef.current) {
        chartRef.current.timeScale().scrollToRealTime()
      }
    } catch (e) { console.error('Update err:', e) }
    setTimeout(() => queueDraw(), 30)
  }, [clusters, currentCluster, getCalculator, isLive])

  // Canvas
  const resizeCanvas = useCallback(() => {
    const c = overlayRef.current, b = chartBoxRef.current
    if (!c || !b) return
    const dpr = window.devicePixelRatio || 1
    c.width = b.clientWidth * dpr; c.height = b.clientHeight * dpr
    c.style.width = b.clientWidth + 'px'; c.style.height = b.clientHeight + 'px'
    const ctx = c.getContext('2d'); if (ctx) ctx.scale(dpr, dpr)
  }, [])

  const queueDraw = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(drawOverlay)
  }, [])

  useEffect(() => { queueDraw() }, [showFP, showVol, clusters, currentCluster, selectedCluster])

  const drawOverlay = useCallback(() => {
    const canvas = overlayRef.current, chart = chartRef.current
    const cs = candleRef.current, vs = volRef.current
    if (!canvas || !chart || !cs || !vs) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = canvas.width / dpr, h = canvas.height / dpr
    ctx.clearRect(0, 0, w, h)

    const calc = getCalculator()
    const allC = calc.getAllClustersForChart()
    if (allC.length === 0) return
    const tmap = calc.getTimeMap()
    const ts = chart.timeScale()

    let barW = 20
    if (allC.length >= 2) {
      const t0 = tmap.get(allC[0].id), t1 = tmap.get(allC[1].id)
      if (t0 && t1) {
        const x0 = ts.timeToCoordinate(t0 as Time), x1 = ts.timeToCoordinate(t1 as Time)
        if (x0 !== null && x1 !== null) barW = Math.abs(x1 - x0)
      }
    }
    barW = Math.max(barW * 0.75, 6)

    for (const cluster of allC) {
      const t = tmap.get(cluster.id)
      if (!t) continue
      const x = ts.timeToCoordinate(t as Time)
      if (x === null || x < -50 || x > w + 50) continue
      const isForming = !cluster.isClosed

      // Volume label acima histograma
      if (showVol) {
        const vy = vs.priceToCoordinate(cluster.volumeTotal)
        if (vy !== null) {
          ctx.font = 'bold 9px Consolas'; ctx.textAlign = 'center'
          ctx.fillStyle = cluster.delta >= 0 ? '#089981' : '#f23645'
          ctx.fillText(fmtV(cluster.volumeTotal), x, vy - 4)
        }
      }

      // Footprint
      if (showFP && cluster.priceLevels.length > 0) {
        const levels = cluster.priceLevels
        const maxLV = Math.max(...levels.map(l => l.volumeTotal), 1)

        for (const lev of levels) {
          const y = cs.priceToCoordinate(lev.price)
          if (y === null) continue
          const hh = Math.max(1.5, barW / levels.length * 0.6)
          const buyW = (lev.volumeBuy / maxLV) * (barW / 2)
          const sellW = (lev.volumeSell / maxLV) * (barW / 2)
          const isPoc = Math.abs(lev.price - cluster.poc) < config.priceLevelSize / 2

          if (lev.volumeSell > 0) {
            ctx.fillStyle = isPoc ? '#ff4444' : isForming ? 'rgba(242,54,69,0.4)' : 'rgba(242,54,69,0.7)'
            ctx.fillRect(x - sellW, y - hh, sellW, hh * 2)
          }
          if (lev.volumeBuy > 0) {
            ctx.fillStyle = isPoc ? '#00cc77' : isForming ? 'rgba(8,153,129,0.4)' : 'rgba(8,153,129,0.7)'
            ctx.fillRect(x, y - hh, buyW, hh * 2)
          }
          if (barW > 35 && lev.volumeTotal > maxLV * 0.3) {
            ctx.font = '8px Consolas'; ctx.fillStyle = '#bbb'; ctx.textAlign = 'center'
            ctx.fillText(fmtV(lev.volumeTotal), x, y + 3)
          }
        }

        // POC
        const pocY = cs.priceToCoordinate(cluster.poc)
        if (pocY !== null) {
          ctx.strokeStyle = isForming ? '#ffd70088' : '#ffeb3b'
          ctx.lineWidth = isForming ? 1 : 1.5
          ctx.setLineDash([3, 2]); ctx.beginPath()
          ctx.moveTo(x - barW / 2 - 2, pocY); ctx.lineTo(x + barW / 2 + 2, pocY)
          ctx.stroke(); ctx.setLineDash([])
        }

        // Delta no topo
        const highY = cs.priceToCoordinate(cluster.high)
        if (highY !== null && barW > 16) {
          ctx.font = 'bold 9px Consolas'
          ctx.fillStyle = cluster.delta >= 0 ? '#089981' : '#f23645'
          ctx.textAlign = 'center'
          ctx.fillText((cluster.delta >= 0 ? '+' : '') + fmtV(cluster.delta), x, highY - 5)
        }

        // Hora embaixo
        const lowY = cs.priceToCoordinate(cluster.low)
        if (lowY !== null && barW > 22) {
          const d = new Date(cluster.startTime)
          ctx.font = '8px Consolas'; ctx.fillStyle = '#555'; ctx.textAlign = 'center'
          ctx.fillText(`${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`, x, lowY + 12)
        }

        // Body ratio warning
        if (barW > 35 && cluster.isClosed && cluster.bodyVolumeRatio < 40) {
          const by = cs.priceToCoordinate((cluster.open + cluster.close) / 2)
          if (by !== null) {
            ctx.font = 'bold 8px Consolas'; ctx.fillStyle = '#ff9800'; ctx.textAlign = 'center'
            ctx.fillText(`⚠${cluster.bodyVolumeRatio.toFixed(0)}%`, x + barW / 2 + 14, by)
          }
        }

        // Forming indicator
        if (isForming) {
          const hy = cs.priceToCoordinate(cluster.high), ly = cs.priceToCoordinate(cluster.low)
          if (hy !== null && ly !== null) {
            ctx.strokeStyle = '#ffd70066'; ctx.lineWidth = 1; ctx.setLineDash([2, 2])
            ctx.strokeRect(x - barW / 2 - 1, hy - 1, barW + 2, ly - hy + 2)
            ctx.setLineDash([])
            ctx.font = 'bold 8px Consolas'; ctx.fillStyle = '#ffd700'
            ctx.fillText('▸', x + barW / 2 + 4, (hy + ly) / 2 + 3)
          }
        }
      }

      // Selected
      if (selectedCluster && selectedCluster.id === cluster.id) {
        const hy = cs.priceToCoordinate(cluster.high), ly = cs.priceToCoordinate(cluster.low)
        if (hy !== null && ly !== null) {
          ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3])
          ctx.strokeRect(x - barW / 2 - 3, hy - 3, barW + 6, ly - hy + 6)
          ctx.setLineDash([])
        }
      }
    }
  }, [getCalculator, config, showFP, showVol, selectedCluster])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontFamily: 'Consolas,monospace' }}>
      {/* Row 1 */}
      <div style={rowSt}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {SYMBOLS.map(s => (
            <button key={s.name} onClick={() => onSwitchSymbol(s)} style={{
              ...btnSt, fontWeight: symbol === s.name ? 700 : 400,
              background: symbol === s.name ? '#089981' : 'transparent',
              color: symbol === s.name ? '#fff' : '#787b86',
              border: `1px solid ${symbol === s.name ? '#089981' : '#2B2B43'}`,
            }}>{s.label}</button>
          ))}
          <div style={{ width: 1, height: 14, background: '#2B2B43' }} />
          {(['delta', 'imbalance', 'both'] as const).map(m => (
            <B key={m} a={config.closeMode === m} o={() => onUpdateConfig({ closeMode: m })}>
              {m === 'delta' ? 'Δ' : m === 'imbalance' ? '%' : 'Ambos'}
            </B>
          ))}
          <div style={{ width: 1, height: 14, background: '#2B2B43' }} />
          <B a={showFP} o={() => setShowFP(!showFP)}>FP</B>
          <B a={showVol} o={() => setShowVol(!showVol)}>Vol</B>
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <span style={{ color: '#555', fontSize: 9 }}>📥</span>
          {[1, 2, 4, 8].map(h => (
            <B key={h} o={() => onLoadHistory(h)} d={isLoadingHistory}>{h}h</B>
          ))}
          {isLoadingHistory && <span style={{ color: '#ffd700', fontSize: 9 }}>⏳</span>}
          <div style={{ width: 1, height: 14, background: '#2B2B43' }} />
          <button onClick={onToggleLive} style={{ ...btnSt, background: isLive ? '#f23645' : '#089981', color: '#fff', fontWeight: 700 }}>
            {isLive ? '⏹' : '▶'}
          </button>
          <button onClick={onReset} style={{ ...btnSt, border: '1px solid #555', color: '#aaa' }}>↺</button>
        </div>
      </div>

      {/* Row 2: Sliders */}
      <div style={{ ...rowSt, gap: 10 }}>
        <Sl l="Δ" v={config.deltaThreshold} min={20} max={5000} step={10} o={v => onUpdateConfig({ deltaThreshold: v })} f={fmtV} />
        <Sl l="Imb%" v={config.imbalanceThreshold} min={50} max={95} o={v => onUpdateConfig({ imbalanceThreshold: v })} f={v => `${v}%`} />
        <Sl l="Min" v={config.minTicksPerCluster} min={5} max={500} step={5} o={v => onUpdateConfig({ minTicksPerCluster: v })} />
        <Sl l="Max" v={config.maxTicksPerCluster} min={50} max={10000} step={50} o={v => onUpdateConfig({ maxTicksPerCluster: v })} />
        <Sl l="Pip" v={parseFloat((config.priceLevelSize * Math.pow(10, digits)).toFixed(1))} min={0.1} max={100} step={0.1}
          o={v => onUpdateConfig({ priceLevelSize: v / Math.pow(10, digits) })} f={v => `${v}`} />
      </div>

      {/* Chart + overlay */}
      <div style={{ position: 'relative', width: '100%', height }}>
        <div ref={chartBoxRef} style={{ width: '100%', height: '100%', background: '#0b0e14', borderRadius: 4, border: '1px solid #1c1f2b' }} />
        <canvas ref={overlayRef} style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none', width: '100%', height: '100%' }} />
      </div>

      {/* Stats */}
      <div style={{ ...rowSt, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(70px,1fr))', gap: 4 }}>
        <St l="Clusters" v={stats.totalClusters} c="#e0e3eb" />
        <St l="Ticks" v={stats.totalTicks} c="#089981" />
        <St l="Δ Méd" v={fmtV(stats.avgDelta)} c="#ffd700" />
        <St l="Δ Max" v={fmtV(stats.maxDelta)} c="#ff9800" />
        <St l="Imb%" v={`${stats.avgImbalance.toFixed(1)}%`} c="#2196f3" />
        <St l="T/C" v={Math.round(stats.avgTicksPerCluster)} c="#f23645" />
        <St l="📌Δ" v={stats.closedByDelta} c="#089981" />
        <St l="📌Max" v={stats.closedByMaxTicks} c="#ff9800" />
        <St l="Body%" v={`${stats.avgBodyRatio.toFixed(0)}%`} c={stats.avgBodyRatio > 50 ? '#089981' : '#ff9800'} />
        <St l="Raw" v={fmtV(getCalculator().getRawTickCount())} c="#787b86" />
      </div>

      {/* Current */}
      {currentCluster && (
        <div style={{ ...rowSt, borderColor: '#ffd70044' }}>
          <span style={{ color: '#ffd700', fontSize: 10, fontWeight: 700 }}>🔄 #{currentCluster.id}</span>
          <span style={{ color: '#aaa', fontSize: 10 }}>T:{currentCluster.tickCount}/{config.maxTicksPerCluster}</span>
          <span style={{ color: currentCluster.delta >= 0 ? '#089981' : '#f23645', fontSize: 10, fontWeight: 700 }}>
            Δ:{currentCluster.delta.toFixed(0)}/{config.deltaThreshold}
          </span>
          <span style={{ color: '#aaa', fontSize: 10 }}>Imb:{currentCluster.imbalanceRatio.toFixed(1)}%</span>
          <span style={{ color: '#aaa', fontSize: 10 }}>Vol:{fmtV(currentCluster.volumeTotal)}</span>
          <span style={{ color: currentCluster.bodyVolumeRatio > 50 ? '#089981' : '#ff9800', fontSize: 10 }}>
            Body:{currentCluster.bodyVolumeRatio.toFixed(0)}%
          </span>
          <div style={{ width: 70, height: 4, background: '#1c1f2b', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ width: `${Math.min(100, (Math.abs(currentCluster.delta) / config.deltaThreshold) * 100)}%`, height: '100%',
              background: currentCluster.delta >= 0 ? '#089981' : '#f23645', transition: 'width 0.1s' }} />
          </div>
        </div>
      )}

      {/* Selected */}
      {selectedCluster && (
        <div style={{ ...rowSt, borderColor: '#ffd700' }}>
          <span style={{ color: '#ffd700', fontSize: 10 }}>📊 #{selectedCluster.id}</span>
          <span style={{ color: '#787b86', fontSize: 9 }}>{new Date(selectedCluster.startTime).toLocaleTimeString('pt-BR')}</span>
          <span style={{ color: '#aaa', fontSize: 9 }}>O:{selectedCluster.open.toFixed(digits)} C:{selectedCluster.close.toFixed(digits)}</span>
          <span style={{ color: '#089981', fontSize: 9 }}>Buy:{fmtV(selectedCluster.volumeBuy)}</span>
          <span style={{ color: '#f23645', fontSize: 9 }}>Sell:{fmtV(selectedCluster.volumeSell)}</span>
          <span style={{ color: '#ffd700', fontSize: 9 }}>POC:{selectedCluster.poc.toFixed(digits)} ({fmtV(selectedCluster.pocVolume)})</span>
          <span style={{ color: selectedCluster.bodyVolumeRatio > 50 ? '#089981' : '#ff9800', fontSize: 9, fontWeight: 700 }}>
            Body:{fmtV(selectedCluster.bodyVolume)}({selectedCluster.bodyVolumeRatio.toFixed(0)}%) Wick:{fmtV(selectedCluster.wickVolume)}({(100 - selectedCluster.bodyVolumeRatio).toFixed(0)}%)
          </span>
        </div>
      )}
    </div>
  )
}

const fmtV = (v: number) => { const a = Math.abs(v); if (a >= 1e6) return `${(v/1e6).toFixed(1)}M`; if (a >= 1e3) return `${(v/1e3).toFixed(1)}K`; return Math.round(v).toString() }
const p2 = (n: number) => n.toString().padStart(2, '0')
const B: React.FC<{ a?: boolean; d?: boolean; o: () => void; children: React.ReactNode }> = ({ a, d, o, children }) => (
  <button onClick={o} disabled={d} style={{ ...btnSt, background: a ? 'rgba(8,153,129,0.15)' : 'transparent',
    border: `1px solid ${a ? '#089981' : '#2B2B43'}`, color: a ? '#089981' : '#787b86', opacity: d ? 0.4 : 1 }}>{children}</button>
)
const Sl: React.FC<{ l: string; v: number; min: number; max: number; step?: number; o: (v: number) => void; f?: (v: number) => string }> = (
  { l, v, min, max, step = 1, o, f }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
    <span style={{ color: '#787b86', fontSize: 9 }}>{l}:</span>
    <input type="range" min={min} max={max} step={step} value={v} onChange={e => o(parseFloat(e.target.value))}
      style={{ width: 50, cursor: 'pointer', accentColor: '#089981' }} />
    <span style={{ color: '#e0e3eb', fontSize: 9, fontWeight: 700, minWidth: 28 }}>{f ? f(v) : v}</span>
  </div>
)
const St: React.FC<{ l: string; v: string | number; c: string }> = ({ l, v, c }) => (
  <div style={{ textAlign: 'center', padding: 2 }}>
    <div style={{ fontSize: 8, color: '#555', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{l}</div>
    <div style={{ fontSize: 12, fontWeight: 700, color: c }}>{v}</div>
  </div>
)
const rowSt: React.CSSProperties = { padding: '6px 10px', background: '#131722', borderRadius: 4, border: '1px solid #1c1f2b',
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }
const btnSt: React.CSSProperties = { padding: '3px 8px', borderRadius: 3, border: '1px solid #2B2B43',
  fontSize: 10, cursor: 'pointer', fontFamily: 'Consolas,monospace', background: 'transparent', color: '#787b86' }
