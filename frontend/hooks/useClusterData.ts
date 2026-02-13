import { useState, useRef, useCallback } from 'react'
import type { TickData, ClusterData, ClusterConfig, ClusterStats } from '../types'
import { ClusterCalculator, defaultConfig } from '../utils/clusterCalculator'

export const useClusterData = (options: Partial<ClusterConfig> = {}) => {
  const initial: ClusterConfig = { ...defaultConfig, ...options }
  const calcRef = useRef(new ClusterCalculator(initial))
  const simRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [clusters, setClusters] = useState<ClusterData[]>([])
  const [currentCluster, setCurrentCluster] = useState<ClusterData | null>(null)
  const [config, setConfig] = useState<ClusterConfig>(initial)
  const [stats, setStats] = useState<ClusterStats>(calcRef.current.getStats())
  const [isLive, setIsLive] = useState(false)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const tickN = useRef(0)
  /** Flag para forçar fitContent no chart depois de carregar dados */
  const [fitRequestId, setFitRequestId] = useState(0)

  const refreshUI = useCallback(() => {
    setClusters(calcRef.current.getClusters())
    setCurrentCluster(calcRef.current.getCurrentCluster())
    setStats(calcRef.current.getStats())
  }, [])

  const processTick = useCallback((tick: TickData) => {
    calcRef.current.processTick(tick)
    tickN.current += 1
    if (tickN.current % 3 === 0) refreshUI()
  }, [refreshUI])

  const reset = useCallback(() => {
    if (simRef.current) { clearInterval(simRef.current); simRef.current = null }
    calcRef.current.reset()
    refreshUI(); setIsLive(false); tickN.current = 0
  }, [refreshUI])

  const updateConfig = useCallback((c: Partial<ClusterConfig>) => {
    calcRef.current.updateConfig(c)
    setConfig(calcRef.current.getConfig())
    if (calcRef.current.getRawTickCount() > 0) {
      calcRef.current.reprocess()
      refreshUI()
      setFitRequestId(prev => prev + 1) // trigger fit
    }
  }, [refreshUI])

  const loadHistory = useCallback(async (url: string, sym: string, hours: number) => {
    setIsLoadingHistory(true)
    try {
      // 1) Verificar versão do backend
      let backendOk = false
      try {
        const rootResp = await fetch(`${url}/`, { signal: AbortSignal.timeout(3000) })
        if (rootResp.ok) {
          const rootData = await rootResp.json()
          const version = rootData.v || rootData.version || '?'
          console.log(`Backend versão: ${version}`)
          if (rootData.routes && Array.isArray(rootData.routes)) {
            backendOk = rootData.routes.some((r: string) => r.includes('/history'))
          } else {
            // Versão antiga sem "routes" no /
            backendOk = false
          }
          if (!backendOk) {
            return {
              success: false,
              error: `Backend ANTIGO (v${version}) sem endpoint /history!\n\n` +
                `SOLUÇÃO:\n` +
                `1. Pare o servidor (Ctrl+C)\n` +
                `2. Copie o NOVO mt5_bridge_server.py do zip para:\n` +
                `   C:\\Users\\ceplac\\Documents\\imbalance-chart\\backend\\\n` +
                `3. Inicie novamente: python backend\\mt5_bridge_server.py\n` +
                `4. Verifique em http://localhost:8000/ que mostra v5.1`
            }
          }
        }
      } catch (e) {
        console.warn('Não conseguiu verificar versão do backend:', e)
        // Prosseguir mesmo assim e tentar /history diretamente
      }

      // 2) Buscar histórico
      const r = await fetch(`${url}/history/${sym}?hours=${hours}`)
      if (!r.ok) {
        if (r.status === 404) {
          return {
            success: false,
            error: `HTTP 404 - Backend NÃO tem /history!\n\n` +
              `O servidor rodando é o arquivo ANTIGO.\n\n` +
              `SOLUÇÃO:\n` +
              `1. Pare o servidor (Ctrl+C no terminal)\n` +
              `2. Substitua o arquivo mt5_bridge_server.py pelo NOVO (do zip)\n` +
              `3. Rode novamente: python backend\\mt5_bridge_server.py`
          }
        }
        throw new Error(`HTTP ${r.status}`)
      }
      const d = await r.json()
      if (d.error) throw new Error(d.error)

      if (d.ticks?.length > 0) {
        const ticks: TickData[] = d.ticks.map((t: any) => ({
          price: t.price, bid: t.bid, ask: t.ask,
          volume: t.volume_synthetic || t.volume || 1,
          side: t.side as 'buy' | 'sell', timestamp: t.timestamp, symbol: t.symbol || sym,
        }))
        calcRef.current.loadFromHistory(ticks)
        refreshUI()
        setFitRequestId(prev => prev + 1) // trigger auto-fit!
        console.log(`📥 ${ticks.length} ticks → ${calcRef.current.getClusters().length} clusters`)
        return { success: true, tickCount: ticks.length }
      }
      return { success: false, error: 'Sem dados retornados pelo MT5 (mercado fechado?)' }
    } catch (e: any) {
      console.error('Erro histórico:', e)
      return { success: false, error: e.message }
    } finally { setIsLoadingHistory(false) }
  }, [refreshUI])

  const startSimulation = useCallback((sym: string = 'EURUSD') => {
    if (simRef.current) clearInterval(simRef.current)
    setIsLive(true)
    const basePrices: Record<string, number> = { EURUSD: 1.085, XAUUSD: 2900, USTEC: 21500 }
    let bp = basePrices[sym] || 1.0
    let n = 0; const nf = bp * 0.00005
    simRef.current = setInterval(() => {
      n++
      const trend = Math.sin(n / 200) * nf * 0.3
      const noise = (Math.random() - 0.5) * nf
      bp += trend + noise
      const sp = bp * 0.00008; const bid = bp - sp / 2; const ask = bp + sp / 2
      const bv = 10 + Math.random() * 40
      const spike = Math.random()
      const vol = spike > 0.95 ? bv * 5 : spike > 0.85 ? bv * 2 : bv
      const side: 'buy' | 'sell' = (trend + noise) >= 0 ? 'buy' : 'sell'
      const dig = sym === 'XAUUSD' || sym === 'USTEC' ? 2 : sym.includes('JPY') ? 3 : 5
      processTick({
        price: parseFloat(bp.toFixed(dig)), bid: parseFloat(bid.toFixed(dig)),
        ask: parseFloat(ask.toFixed(dig)), volume: parseFloat(vol.toFixed(2)),
        side, timestamp: Date.now(), symbol: sym,
      })
    }, 50)
  }, [processTick])

  const stopSimulation = useCallback(() => {
    if (simRef.current) { clearInterval(simRef.current); simRef.current = null }
    setIsLive(false); refreshUI()
  }, [refreshUI])

  const getCalculator = useCallback(() => calcRef.current, [])

  return {
    clusters, currentCluster, config, stats,
    isLive, isLoadingHistory, fitRequestId,
    processTick, reset, updateConfig,
    startSimulation, stopSimulation,
    getCalculator, loadHistory,
  }
}
