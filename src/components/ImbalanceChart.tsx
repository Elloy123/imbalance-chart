import React, { useEffect, useRef, useCallback } from 'react'
import { createChart } from 'lightweight-charts'
import type { IChartApi, ISeriesApi } from 'lightweight-charts'
import { useClusterData } from '../hooks/useClusterData'
import type { ClusterConfig } from '../types'

interface ImbalanceChartProps {
  height?: number
  symbol?: string
  initialConfig?: Partial<ClusterConfig>
}

export const ImbalanceChart: React.FC<ImbalanceChartProps> = ({
  height = 600,
  symbol = 'EURUSD',
  initialConfig = {},
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)

  const {
    clusters,
    currentCluster,
    config,
    stats,
    isLive,
    startSimulation,
    stopSimulation,
    reset,
    updateConfig,
    getCalculator,
  } = useClusterData(initialConfig)

  useEffect(() => {
    if (!chartContainerRef.current) return

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: '#131722' },
        textColor: '#d1d4dc',
        fontSize: 12,
      },
      grid: {
        vertLines: { color: '#2B2B43' },
        horzLines: { color: '#2B2B43' },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: '#758696', labelBackgroundColor: '#758696' },
        horzLine: { color: '#758696', labelBackgroundColor: '#758696' },
      },
      rightPriceScale: {
        borderColor: '#2B2B43',
        scaleMargins: { top: 0.1, bottom: 0.2 },
      },
      timeScale: {
        borderColor: '#2B2B43',
        timeVisible: false,
        tickMarkFormatter: (time: number) => `C${time}`,
      },
    })

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: false,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    })

    const volumeSeries = chart.addHistogramSeries({
      color: '#26a69a',
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    })

    volumeSeries.priceScale().applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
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

  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return

    const calculator = getCalculator()
    const candleData = calculator.getCandlestickData()
    const volumeData = calculator.getVolumeData()

    // CORREÇÃO: Remover tipos explícitos e usar "as any" para contornar o erro
    const formattedCandleData = candleData.map(d => ({
      time: d.time,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    })) as any

    const formattedVolumeData = volumeData.map(d => ({
      time: d.time,
      value: d.value,
      color: d.color,
    })) as any

    candleSeriesRef.current.setData(formattedCandleData)
    volumeSeriesRef.current.setData(formattedVolumeData)

    if (chartRef.current && candleData.length > 0) {
      chartRef.current.timeScale().fitContent()
    }
  }, [clusters, currentCluster, getCalculator])

  const handleThresholdChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value)
    updateConfig({ imbalanceThreshold: value })
  }, [updateConfig])

  const toggleLive = () => {
    if (isLive) {
      stopSimulation()
    } else {
      startSimulation(symbol)
    }
  }

  const formatVolume = (vol: number) => {
    if (vol >= 1000000) return `${(vol / 1000000).toFixed(1)}M`
    if (vol >= 1000) return `${(vol / 1000).toFixed(1)}K`
    return vol.toString()
  }

  const getImbalanceColor = (imb: number) => {
    if (imb > 50) return '#26a69a'
    if (imb < -50) return '#ef5350'
    return '#d1d4dc'
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontFamily: 'sans-serif' }}>
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        padding: '12px 16px',
        background: '#1e222d',
        borderRadius: '8px',
        border: '1px solid #2B2B43',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <h2 style={{ margin: 0, color: '#d1d4dc', fontSize: '18px' }}>
            {symbol} <span style={{ color: '#758696', fontSize: '14px' }}>Atemporal</span>
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ color: '#758696', fontSize: '12px' }}>Threshold:</label>
            <input
              type="range"
              min="50"
              max="95"
              value={config.imbalanceThreshold}
              onChange={handleThresholdChange}
              style={{ width: '100px' }}
            />
            <span style={{ color: '#d1d4dc', fontSize: '12px', fontWeight: 'bold' }}>
              {config.imbalanceThreshold}%
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={toggleLive}
            style={{
              padding: '8px 16px',
              borderRadius: '4px',
              border: 'none',
              background: isLive ? '#ef5350' : '#26a69a',
              color: 'white',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontSize: '12px',
            }}
          >
            {isLive ? '⏹ Parar' : '▶ Iniciar'}
          </button>

          <button
            onClick={reset}
            style={{
              padding: '8px 16px',
              borderRadius: '4px',
              border: '1px solid #758696',
              background: 'transparent',
              color: '#d1d4dc',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            ↺ Reset
          </button>
        </div>
      </div>

      <div
        ref={chartContainerRef}
        style={{
          width: '100%',
          height: `${height}px`,
          background: '#131722',
          borderRadius: '8px',
          border: '1px solid #2B2B43',
        }}
      />

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: '12px',
        padding: '12px 16px',
        background: '#1e222d',
        borderRadius: '8px',
        border: '1px solid #2B2B43',
      }}>
        <StatBox label="Clusters" value={stats.totalClusters} color="#d1d4dc" />
        <StatBox label="Imb Médio" value={`${stats.avgImbalance}%`} color="#ffd700" />
        <StatBox label="Volume" value={formatVolume(stats.totalVolume)} color="#26a69a" />
        <StatBox label="Ticks/Clust" value={stats.avgTicksPerCluster} color="#ef5350" />
      </div>

      {currentCluster && (
        <div style={{
          padding: '12px 16px',
          background: '#1e222d',
          borderRadius: '8px',
          border: '1px solid #2B2B43',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <span style={{ color: '#758696', fontSize: '12px' }}>Cluster Atual:</span>
          <div style={{ display: 'flex', gap: '16px', fontSize: '12px' }}>
            <span style={{ color: '#d1d4dc' }}>Ticks: <strong>{currentCluster.tickCount}</strong></span>
            <span style={{ color: '#d1d4dc' }}>Imb: <strong style={{ color: getImbalanceColor(currentCluster.imbalanceRatio || 0) }}>
              {(currentCluster.imbalanceRatio || 0).toFixed(1)}%
            </strong></span>
            <span style={{ color: '#d1d4dc' }}>Vol: <strong>{formatVolume(currentCluster.volumeTotal || 0)}</strong></span>
          </div>
        </div>
      )}
    </div>
  )
}

const StatBox: React.FC<{ label: string; value: string | number; color: string }> = ({ label, value, color }) => (
  <div style={{ textAlign: 'center' }}>
    <div style={{ fontSize: '10px', color: '#758696', marginBottom: '4px', textTransform: 'uppercase' }}>{label}</div>
    <div style={{ fontSize: '18px', fontWeight: 'bold', color }}>{value}</div>
  </div>
)