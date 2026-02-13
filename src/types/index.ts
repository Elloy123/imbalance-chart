export interface TickData {
  price: number
  bid: number
  ask: number
  volume: number
  side: 'buy' | 'sell' | 'unknown'
  timestamp: number
  symbol: string
}

export interface ClusterData {
  id: number
  open: number
  high: number
  low: number
  close: number
  volumeBuy: number
  volumeSell: number
  volumeTotal: number
  imbalanceRatio: number
  tickCount: number
  startTime: number
  endTime: number
  isClosed: boolean
}

export interface ClusterConfig {
  imbalanceThreshold: number
  minTicksPerCluster: number
  maxClusterSize: number
}

export interface ChartSettings {
  upColor: string
  downColor: string
  neutralColor: string
  showVolumeProfile: boolean
  clusterWidth: number
}

export type TimeFormat = 'timestamp' | 'clusterIndex' | 'relative'
