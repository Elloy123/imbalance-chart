import React, { useEffect, useState, useCallback } from 'react'
import { ImbalanceChart } from './components/ImbalanceChart'
import { FootprintPanel } from './components/FootprintPanel'
import { useClusterData } from './hooks/useClusterData'
import { useWebSocket } from './hooks/useWebSocket'
import type { ClusterData, SymbolPreset } from './types'

const BACKEND = 'http://localhost:8000'
const WS = 'ws://localhost:8000/ws'

function App() {
  const [sel, setSel] = useState<ClusterData | null>(null)
  const [showFP, setShowFP] = useState(true)
  const [symbol, setSymbol] = useState('EURUSD')

  const {
    clusters, currentCluster, config, stats,
    isLive, isLoadingHistory,
    processTick, reset, updateConfig,
    startSimulation, stopSimulation,
    getCalculator, loadHistory,
  } = useClusterData({
    deltaThreshold: 300, imbalanceThreshold: 70,
    minTicksPerCluster: 30, maxTicksPerCluster: 500,
    closeMode: 'both', priceLevelSize: 0.0001,
  })

  const { connected } = useWebSocket(WS, processTick)

  useEffect(() => {
    if (clusters.length > 0 && !sel) setSel(clusters[clusters.length - 1])
  }, [clusters])

  const toggle = () => { if (isLive) stopSimulation(); else startSimulation(symbol) }

  const handleHistory = useCallback(async (h: number) => {
    const r = await loadHistory(BACKEND, symbol, h)
    if (r.success) {
      const all = getCalculator().getClusters()
      if (all.length > 0) setSel(all[all.length - 1])
    } else {
      alert(`Erro ao carregar histórico:\n${r.error}\n\nVerifique:\n1. Backend rodando (python mt5_bridge_server.py)\n2. MT5 aberto e logado\n3. Símbolo ${symbol} disponível no MT5`)
    }
  }, [loadHistory, getCalculator, symbol])

  const handleSwitchSymbol = useCallback(async (preset: SymbolPreset) => {
    // Parar tudo
    if (isLive) stopSimulation()
    reset()
    setSel(null)

    // Atualizar config pro ativo
    updateConfig({
      priceLevelSize: preset.priceLevelSize,
      deltaThreshold: preset.deltaThreshold,
    })
    setSymbol(preset.name)

    // Notificar backend
    try {
      await fetch(`${BACKEND}/switch_symbol/${preset.name}`, { method: 'POST' })
    } catch { /* Backend offline, ok */ }
  }, [isLive, stopSimulation, reset, updateConfig])

  const digits = symbol === 'XAUUSD' || symbol === 'USTEC' ? 2 : symbol.includes('JPY') ? 3 : 5

  return (
    <div style={{ minHeight: '100vh', background: '#07080d', padding: 8, boxSizing: 'border-box' }}>
      <div style={{ position: 'fixed', top: 6, right: 6, display: 'flex', gap: 4, zIndex: 1000 }}>
        <div style={{ padding: '3px 8px', borderRadius: 3, fontSize: 9, fontWeight: 700, color: '#fff', background: connected ? '#089981' : '#555' }}>
          {connected ? '🟢 MT5' : '⚫ Off'}
        </div>
        <button onClick={() => setShowFP(!showFP)} style={{ padding: '3px 8px', borderRadius: 3, fontSize: 9, fontWeight: 700,
          background: showFP ? '#7b1fa2' : '#333', color: '#fff', border: 'none', cursor: 'pointer' }}>
          FP {showFP ? '✓' : ''}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, height: 'calc(100vh - 16px)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <ImbalanceChart
            symbol={symbol}
            height={showFP ? Math.max(window.innerHeight - 260, 380) : 550}
            clusters={clusters} currentCluster={currentCluster}
            config={config} stats={stats}
            isLive={isLive} isLoadingHistory={isLoadingHistory}
            onToggleLive={toggle}
            onReset={() => { reset(); setSel(null) }}
            onUpdateConfig={updateConfig}
            getCalculator={getCalculator}
            onLoadHistory={handleHistory}
            onSelectCluster={setSel}
            selectedCluster={sel}
            onSwitchSymbol={handleSwitchSymbol}
          />
        </div>
        {showFP && (
          <div style={{ width: 300, flexShrink: 0 }}>
            <FootprintPanel cluster={sel} priceDecimals={digits} />
          </div>
        )}
      </div>
    </div>
  )
}

export default App
