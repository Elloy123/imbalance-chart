import type { TickData, ClusterData, ClusterConfig, ClusterStats, PriceLevel } from '../types'

export class ClusterCalculator {
  private clusters: ClusterData[] = []
  private currentCluster: ClusterData | null = null
  private currentPriceLevels: Map<number, PriceLevel> = new Map()
  private clusterId = 0
  private config: ClusterConfig
  /** Armazena TODOS os ticks para reprocessamento */
  private rawTicks: TickData[] = []

  constructor(config: ClusterConfig) {
    this.config = { ...config }
  }

  processTick(tick: TickData, storeTick = true): { newCluster: boolean; cluster?: ClusterData } {
    if (storeTick) this.rawTicks.push(tick)

    if (!this.currentCluster) {
      this.startNewCluster(tick)
      return { newCluster: false }
    }
    this.updateCluster(tick)
    const reason = this.getCloseReason(this.currentCluster)
    if (reason !== 'none') {
      this.currentCluster.closeReason = reason
      const completed = this.closeCurrentCluster()
      this.startNewCluster(tick)
      return { newCluster: true, cluster: completed }
    }
    return { newCluster: false }
  }

  private updateCluster(tick: TickData): void {
    const c = this.currentCluster!
    c.high = Math.max(c.high, tick.price)
    c.low = Math.min(c.low, tick.price)
    c.close = tick.price
    c.endTime = tick.timestamp
    c.tickCount += 1
    const isBuy = tick.side === 'buy'
    const vol = tick.volume
    if (isBuy) c.volumeBuy += vol; else c.volumeSell += vol
    c.volumeTotal = c.volumeBuy + c.volumeSell
    c.delta = c.volumeBuy - c.volumeSell
    if (c.volumeTotal > 0) {
      c.deltaPercent = (c.delta / c.volumeTotal) * 100
      c.imbalanceRatio = c.deltaPercent
    }
    const lp = this.roundToLevel(tick.price)
    const ex = this.currentPriceLevels.get(lp)
    if (ex) {
      if (isBuy) ex.volumeBuy += vol; else ex.volumeSell += vol
      ex.volumeTotal = ex.volumeBuy + ex.volumeSell
      ex.delta = ex.volumeBuy - ex.volumeSell
      ex.count += 1
    } else {
      this.currentPriceLevels.set(lp, {
        price: lp, volumeBuy: isBuy ? vol : 0, volumeSell: isBuy ? 0 : vol,
        volumeTotal: vol, delta: isBuy ? vol : -vol, count: 1,
      })
    }
  }

  private roundToLevel(price: number): number {
    const s = this.config.priceLevelSize
    return Math.round(price / s) * s
  }

  private getCloseReason(c: ClusterData): ClusterData['closeReason'] {
    if (c.tickCount >= this.config.maxTicksPerCluster) return 'maxTicks'
    if (c.tickCount < this.config.minTicksPerCluster) return 'none'
    const m = this.config.closeMode
    if ((m === 'delta' || m === 'both') && this.config.deltaThreshold > 0 && Math.abs(c.delta) >= this.config.deltaThreshold) return 'delta'
    if ((m === 'imbalance' || m === 'both') && Math.abs(c.imbalanceRatio) >= this.config.imbalanceThreshold) return 'delta'
    if (this.config.volumeThreshold > 0 && c.volumeTotal >= this.config.volumeThreshold) return 'volume'
    return 'none'
  }

  private startNewCluster(tick: TickData): void {
    this.clusterId += 1
    this.currentPriceLevels = new Map()
    const isBuy = tick.side === 'buy'
    const vol = tick.volume
    const lp = this.roundToLevel(tick.price)
    this.currentPriceLevels.set(lp, {
      price: lp, volumeBuy: isBuy ? vol : 0, volumeSell: isBuy ? 0 : vol,
      volumeTotal: vol, delta: isBuy ? vol : -vol, count: 1,
    })
    this.currentCluster = {
      id: this.clusterId, open: tick.price, high: tick.price, low: tick.price, close: tick.price,
      volumeBuy: isBuy ? vol : 0, volumeSell: isBuy ? 0 : vol, volumeTotal: vol,
      delta: isBuy ? vol : -vol, deltaPercent: isBuy ? 100 : -100, imbalanceRatio: isBuy ? 100 : -100,
      tickCount: 1, startTime: tick.timestamp, endTime: tick.timestamp,
      isClosed: false, closeReason: 'none', priceLevels: [],
      poc: tick.price, pocVolume: vol, bodyVolume: vol, wickVolume: 0, bodyVolumeRatio: 100,
    }
  }

  private computeMetrics(levels: PriceLevel[], open: number, close: number) {
    if (levels.length === 0) return { poc: open, pocVolume: 0, bodyVolume: 0, wickVolume: 0, bodyVolumeRatio: 0 }
    let poc = levels[0]
    for (const l of levels) if (l.volumeTotal > poc.volumeTotal) poc = l
    const bH = Math.max(open, close), bL = Math.min(open, close), ls = this.config.priceLevelSize
    let bodyVol = 0, totalVol = 0
    for (const l of levels) {
      totalVol += l.volumeTotal
      if (l.price >= bL - ls / 2 && l.price <= bH + ls / 2) bodyVol += l.volumeTotal
    }
    return { poc: poc.price, pocVolume: poc.volumeTotal, bodyVolume: bodyVol, wickVolume: totalVol - bodyVol, bodyVolumeRatio: totalVol > 0 ? (bodyVol / totalVol) * 100 : 0 }
  }

  private closeCurrentCluster(): ClusterData {
    const levels = Array.from(this.currentPriceLevels.values()).sort((a, b) => b.price - a.price)
    const metrics = this.computeMetrics(levels, this.currentCluster!.open, this.currentCluster!.close)
    const cluster: ClusterData = { ...this.currentCluster!, isClosed: true, priceLevels: levels, ...metrics }
    this.clusters.push(cluster)
    return cluster
  }

  getClusters(): ClusterData[] { return [...this.clusters] }

  getCurrentCluster(): ClusterData | null {
    if (!this.currentCluster) return null
    const levels = Array.from(this.currentPriceLevels.values()).sort((a, b) => b.price - a.price)
    const metrics = this.computeMetrics(levels, this.currentCluster.open, this.currentCluster.close)
    return { ...this.currentCluster, priceLevels: levels, ...metrics }
  }

  /**
   * Retorna TODOS os clusters incluindo o atual formando
   * Para que o gráfico mostre o cluster em formação
   */
  getAllClustersForChart(): ClusterData[] {
    const all = [...this.clusters]
    const cur = this.getCurrentCluster()
    if (cur && cur.tickCount > 1) all.push(cur)
    return all
  }

  getCandlestickData() {
    const all = this.getAllClustersForChart()
    const seen = new Set<number>()
    return all.map(c => {
      let t = Math.floor(c.startTime / 1000)
      while (seen.has(t)) t++
      seen.add(t)
      return { time: t, open: c.open, high: c.high, low: c.low, close: c.close }
    })
  }

  getVolumeData() {
    const all = this.getAllClustersForChart()
    const seen = new Set<number>()
    return all.map(c => {
      let t = Math.floor(c.startTime / 1000)
      while (seen.has(t)) t++
      seen.add(t)
      return { time: t, value: c.volumeTotal, color: c.delta >= 0 ? 'rgba(8,153,129,0.6)' : 'rgba(242,54,69,0.6)' }
    })
  }

  getTimeMap(): Map<number, number> {
    const all = this.getAllClustersForChart()
    const tmap = new Map<number, number>()
    const seen = new Set<number>()
    all.forEach(c => { let t = Math.floor(c.startTime / 1000); while (seen.has(t)) t++; seen.add(t); tmap.set(c.id, t) })
    return tmap
  }

  getStats(): ClusterStats {
    const cls = this.clusters
    if (cls.length === 0) return { totalClusters: 0, avgImbalance: 0, totalVolume: 0, avgTicksPerCluster: 0, totalTicks: 0, avgDelta: 0, maxDelta: 0, closedByDelta: 0, closedByMaxTicks: 0, avgBodyRatio: 0 }
    const n = cls.length, tt = cls.reduce((s, c) => s + c.tickCount, 0), d = cls.map(c => Math.abs(c.delta))
    return {
      totalClusters: n, avgImbalance: cls.reduce((s, c) => s + Math.abs(c.imbalanceRatio), 0) / n,
      totalVolume: cls.reduce((s, c) => s + c.volumeTotal, 0), avgTicksPerCluster: tt / n, totalTicks: tt,
      avgDelta: d.reduce((a, b) => a + b, 0) / n, maxDelta: Math.max(...d),
      closedByDelta: cls.filter(c => c.closeReason === 'delta').length,
      closedByMaxTicks: cls.filter(c => c.closeReason === 'maxTicks').length,
      avgBodyRatio: cls.reduce((s, c) => s + c.bodyVolumeRatio, 0) / n,
    }
  }

  /** Reprocessar TODOS os ticks armazenados com config atual */
  reprocess(): void {
    const ticks = [...this.rawTicks]
    this.clusters = []; this.currentCluster = null; this.currentPriceLevels = new Map(); this.clusterId = 0
    for (const t of ticks) this.processTick(t, false) // false = não re-armazenar
  }

  reset(): void {
    this.clusters = []; this.currentCluster = null; this.currentPriceLevels = new Map()
    this.clusterId = 0; this.rawTicks = []
  }

  loadFromHistory(ticks: TickData[]): void {
    this.reset()
    for (const t of ticks) this.processTick(t)
    if (this.currentCluster && this.currentCluster.tickCount > 0) {
      this.currentCluster.closeReason = 'manual'
      this.closeCurrentCluster()
      this.currentCluster = null
    }
  }

  getRawTickCount(): number { return this.rawTicks.length }

  updateConfig(c: Partial<ClusterConfig>): void { this.config = { ...this.config, ...c } }
  getConfig(): ClusterConfig { return { ...this.config } }
}

export const defaultConfig: ClusterConfig = {
  deltaThreshold: 300, imbalanceThreshold: 70,
  minTicksPerCluster: 30, maxTicksPerCluster: 500,
  volumeThreshold: 0, closeMode: 'both', priceLevelSize: 0.0001,
}
