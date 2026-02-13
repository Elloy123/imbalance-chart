import { useState, useCallback, useRef, useEffect } from 'react'
import type { TickData, ClusterData, ClusterConfig } from '../types'
import { ClusterCalculator, defaultConfig } from '../utils/clusterCalculator'

export const useClusterData = (initialConfig: Partial<ClusterConfig> = {}) => {
  const [config, setConfig] = useState<ClusterConfig>({
    ...defaultConfig,
    ...initialConfig,
  })

  const [clusters, setClusters] = useState<ClusterData[]>([])
  const [currentCluster, setCurrentCluster] = useState<Partial<ClusterData> | null>(null)
  const [isLive, setIsLive] = useState(false)
  const [stats, setStats] = useState({
    totalClusters: 0,
    avgImbalance: 0,
    totalVolume: 0,
    avgTicksPerCluster: 0,
  })

  const calculatorRef = useRef(new ClusterCalculator(config))
  const animationFrameRef = useRef<number | null>(null)

  useEffect(() => {
    calculatorRef.current.updateConfig(config)
  }, [config])

  useEffect(() => {
    if (clusters.length > 0) {
      const avgImbalance = clusters.reduce((sum, c) => sum + Math.abs(c.imbalanceRatio), 0) / clusters.length
      const totalVolume = clusters.reduce((sum, c) => sum + c.volumeTotal, 0)
      const avgTicks = clusters.reduce((sum, c) => sum + c.tickCount, 0) / clusters.length

      setStats({
        totalClusters: clusters.length,
        avgImbalance: Number(avgImbalance.toFixed(1)),
        totalVolume,
        avgTicksPerCluster: Math.round(avgTicks),
      })
    }
  }, [clusters])

  const processTick = useCallback((tick: TickData) => {
    const result = calculatorRef.current.processTick(tick)
    setCurrentCluster(calculatorRef.current.getCurrentCluster())

    if (result.newCluster && result.cluster) {
      setClusters(prev => [...prev, result.cluster!])
    }

    return result
  }, [])

  const processTicks = useCallback((ticks: TickData[]) => {
    let lastResult: { newCluster: boolean; cluster?: ClusterData } = { newCluster: false }

    ticks.forEach(tick => {
      lastResult = calculatorRef.current.processTick(tick)
    })

    setCurrentCluster(calculatorRef.current.getCurrentCluster())
    setClusters(calculatorRef.current.getClusters())

    return lastResult
  }, [])

  const reset = useCallback(() => {
    calculatorRef.current.reset()
    setClusters([])
    setCurrentCluster(null)
  }, [])

  const updateConfig = useCallback((newConfig: Partial<ClusterConfig>) => {
    setConfig(prev => ({ ...prev, ...newConfig }))
  }, [])

  const startSimulation = useCallback((symbol: string = 'EURUSD') => {
    setIsLive(true)
    let basePrice = 1.0850

    const simulate = () => {
      const imbalance = (Math.random() - 0.5) * 2
      const side: 'buy' | 'sell' = imbalance > 0 ? 'buy' : 'sell'
      const volume = Math.floor(Math.random() * 100) + 1

      const priceChange = (Math.random() - 0.5) * 0.0010
      basePrice += priceChange

      const tick: TickData = {
        price: basePrice,
        bid: basePrice - 0.0001,
        ask: basePrice + 0.0001,
        volume,
        side,
        timestamp: Date.now(),
        symbol,
      }

      processTick(tick)

      const delay = Math.random() * 400 + 100
      animationFrameRef.current = window.setTimeout(simulate, delay) as unknown as number
    }

    simulate()
  }, [processTick])

  const stopSimulation = useCallback(() => {
    setIsLive(false)
    if (animationFrameRef.current) {
      clearTimeout(animationFrameRef.current)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        clearTimeout(animationFrameRef.current)
      }
    }
  }, [])

  return {
    clusters,
    currentCluster,
    config,
    stats,
    isLive,
    processTick,
    processTicks,
    reset,
    updateConfig,
    startSimulation,
    stopSimulation,
    getCalculator: () => calculatorRef.current,
  }
}
