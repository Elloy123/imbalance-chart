import type { TickData, ClusterData, ClusterConfig } from '../types'

export class ClusterCalculator {
  private clusters: ClusterData[] = []
  private currentCluster: Partial<ClusterData> | null = null
  private clusterId = 0
  private config: ClusterConfig

  constructor(config: ClusterConfig) {
    this.config = config
  }

  processTick(tick: TickData): { newCluster: boolean; cluster?: ClusterData } {
    if (!this.currentCluster) {
      this.startNewCluster(tick)
      return { newCluster: false }
    }

    const current = this.currentCluster as ClusterData

    current.high = Math.max(current.high, tick.price)
    current.low = Math.min(current.low, tick.price)
    current.close = tick.price
    current.volumeTotal += tick.volume
    current.tickCount += 1
    current.endTime = tick.timestamp

    if (tick.side === 'buy') {
      current.volumeBuy += tick.volume
    } else if (tick.side === 'sell') {
      current.volumeSell += tick.volume
    } else {
      const avgPrice = (current.open + current.close) / 2
      if (tick.price >= avgPrice) {
        current.volumeBuy += tick.volume
      } else {
        current.volumeSell += tick.volume
      }
    }

    const totalVolume = current.volumeBuy + current.volumeSell
    if (totalVolume > 0) {
      current.imbalanceRatio = ((current.volumeBuy - current.volumeSell) / totalVolume) * 100
    }

    const shouldClose = this.shouldCloseCluster(current)

    if (shouldClose) {
      const completedCluster = this.closeCurrentCluster()
      this.startNewCluster(tick)
      return { newCluster: true, cluster: completedCluster }
    }

    return { newCluster: false }
  }

  private shouldCloseCluster(cluster: ClusterData): boolean {
    const imbalanceAbs = Math.abs(cluster.imbalanceRatio)
    if (imbalanceAbs >= this.config.imbalanceThreshold && cluster.tickCount >= this.config.minTicksPerCluster) {
      return true
    }
    if (cluster.tickCount >= this.config.maxClusterSize) {
      return true
    }
    return false
  }

  private startNewCluster(tick: TickData): void {
    this.clusterId += 1
    this.currentCluster = {
      id: this.clusterId,
      open: tick.price,
      high: tick.price,
      low: tick.price,
      close: tick.price,
      volumeBuy: tick.side === 'buy' ? tick.volume : 0,
      volumeSell: tick.side === 'sell' ? tick.volume : 0,
      volumeTotal: tick.volume,
      imbalanceRatio: 0,
      tickCount: 1,
      startTime: tick.timestamp,
      endTime: tick.timestamp,
      isClosed: false,
    }
  }

  private closeCurrentCluster(): ClusterData {
    const cluster = { ...this.currentCluster, isClosed: true } as ClusterData
    this.clusters.push(cluster)
    return cluster
  }

  getClusters(): ClusterData[] {
    return [...this.clusters]
  }

  getCurrentCluster(): Partial<ClusterData> | null {
    return this.currentCluster ? { ...this.currentCluster } : null
  }

  getCandlestickData() {
    return this.clusters.map((cluster, index) => ({
      time: index,
      open: cluster.open,
      high: cluster.high,
      low: cluster.low,
      close: cluster.close,
      customValues: {
        imbalance: cluster.imbalanceRatio.toFixed(1),
        volumeBuy: cluster.volumeBuy,
        volumeSell: cluster.volumeSell,
        tickCount: cluster.tickCount,
        duration: cluster.endTime - cluster.startTime,
      }
    }))
  }

  getVolumeData() {
    return this.clusters.map((cluster, index) => ({
      time: index,
      value: cluster.volumeTotal,
      color: cluster.imbalanceRatio > 0 ? '#26a69a' : '#ef5350',
    }))
  }

  reset(): void {
    this.clusters = []
    this.currentCluster = null
    this.clusterId = 0
  }

  updateConfig(newConfig: Partial<ClusterConfig>): void {
    this.config = { ...this.config, ...newConfig }
  }
}

export const defaultConfig: ClusterConfig = {
  imbalanceThreshold: 70,
  minTicksPerCluster: 5,
  maxClusterSize: 1000,
}
