import React, { useEffect, useRef } from 'react'
import { createChart } from 'lightweight-charts'
import type { IChartApi, ISeriesApi } from 'lightweight-charts'
import type { ClusterData, ClusterStats } from '../types'
import type { ClusterCalculator } from '../utils/clusterCalculator'

interface TimeframeChartProps {
  height?: number
  symbol?: string
  clusters: ClusterData[]
  currentCluster: ClusterData | null
  stats: ClusterStats
  getCalculator: () => ClusterCalculator
}

/**
 * Gráfico baseado em TEMPO (timestamp real)
 * Para comparação com o gráfico atemporal
 */
export const TimeframeChart: React.FC<TimeframeChartProps> = ({
  height = 350,
  symbol = 'EURUSD',
  clusters,
  currentCluster,
  stats,
  getCalculator,
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)

  // Inicializar gráfico
  useEffect(() => {
    if (!chartContainerRef.current) return

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: '#0d1117' },
        textColor: '#8b949e',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#161b22' },
        horzLines: { color: '#161b22' },
      },
      crosshair: {
        mode: 0,
        vertLine: { color: '#58a6ff', labelBackgroundColor: '#1f2937' },
        horzLine: { color: '#58a6ff', labelBackgroundColor: '#1f2937' },
      },
      rightPriceScale: {
        borderColor: '#21262d',
        scaleMargins: { top: 0.1, bottom: 0.25 },
      },
      timeScale: {
        borderColor: '#21262d',
        timeVisible: true,
        secondsVisible: true,
      },
    })

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#3fb950',
      downColor: '#f85149',
      borderVisible: false,
      wickUpColor: '#3fb950',
      wickDownColor: '#f85149',
    })

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    })

    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    })

    chartRef.current = chart
    candleSeriesRef.current = candleSeries
    volumeSeriesRef.current = volumeSeries

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        })
      }
    }

    window.addEventListener('resize', handleResize)
    handleResize()

    return () => {
      window.removeEventListener('resize', handleResize)
      chart.remove()
    }
  }, [])

  // Atualizar dados
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return

    const calculator = getCalculator()
    const candleData = calculator.getTimeBasedCandlestickData()
    const volumeData = calculator.getTimeBasedVolumeData()

    if (candleData.length === 0) return

    try {
      candleSeriesRef.current.setData(candleData as any)
      volumeSeriesRef.current.setData(volumeData as any)

      if (chartRef.current) {
        chartRef.current.timeScale().fitContent()
      }
    } catch (e) {
      console.error('Erro ao atualizar gráfico temporal:', e)
    }
  }, [clusters, currentCluster, getCalculator])

  const fmt = (v: number) => {
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`
    if (v >= 1000) return `${(v / 1000).toFixed(1)}K`
    return Math.round(v).toString()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontFamily: "'Segoe UI', sans-serif" }}>
      {/* Header */}
      <div style={{
        padding: '8px 14px',
        background: '#0d1117',
        borderRadius: '6px',
        border: '1px solid #21262d',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <h3 style={{ margin: 0, color: '#c9d1d9', fontSize: '14px' }}>
          ⏱ {symbol} <span style={{ color: '#8b949e', fontSize: '11px', fontWeight: 400 }}>TEMPORAL (Clusters por Timestamp)</span>
        </h3>
        <div style={{ display: 'flex', gap: '12px', fontSize: '10px' }}>
          <span style={{ color: '#8b949e' }}>
            Clusters: <strong style={{ color: '#c9d1d9' }}>{stats.totalClusters}</strong>
          </span>
          <span style={{ color: '#8b949e' }}>
            Ticks: <strong style={{ color: '#3fb950' }}>{stats.totalTicks}</strong>
          </span>
          <span style={{ color: '#8b949e' }}>
            Vol: <strong style={{ color: '#58a6ff' }}>{fmt(stats.totalVolume)}</strong>
          </span>
        </div>
      </div>

      {/* Chart */}
      <div
        ref={chartContainerRef}
        style={{
          width: '100%',
          height: `${height}px`,
          background: '#0d1117',
          borderRadius: '6px',
          border: '1px solid #21262d',
        }}
      />
    </div>
  )
}
