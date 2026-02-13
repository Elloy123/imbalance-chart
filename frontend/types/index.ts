export interface TickData {
  price: number; bid: number; ask: number; volume: number
  side: 'buy' | 'sell' | 'unknown'; timestamp: number; symbol: string
}

export interface PriceLevel {
  price: number; volumeBuy: number; volumeSell: number
  volumeTotal: number; delta: number; count: number
}

export interface ClusterData {
  id: number; open: number; high: number; low: number; close: number
  volumeBuy: number; volumeSell: number; volumeTotal: number
  delta: number; deltaPercent: number; imbalanceRatio: number
  tickCount: number; startTime: number; endTime: number
  isClosed: boolean; closeReason: 'delta' | 'maxTicks' | 'volume' | 'manual' | 'none'
  priceLevels: PriceLevel[]
  poc: number; pocVolume: number
  bodyVolume: number; wickVolume: number; bodyVolumeRatio: number
}

export interface ClusterConfig {
  deltaThreshold: number; imbalanceThreshold: number
  minTicksPerCluster: number; maxTicksPerCluster: number
  volumeThreshold: number; closeMode: 'delta' | 'imbalance' | 'both'
  priceLevelSize: number
}

export interface ClusterStats {
  totalClusters: number; avgImbalance: number; totalVolume: number
  avgTicksPerCluster: number; totalTicks: number; avgDelta: number
  maxDelta: number; closedByDelta: number; closedByMaxTicks: number
  avgBodyRatio: number
}

export interface SymbolPreset {
  name: string; label: string; priceLevelSize: number; digits: number
  deltaThreshold: number
}
