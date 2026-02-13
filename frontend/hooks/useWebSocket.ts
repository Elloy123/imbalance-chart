import { useEffect, useRef, useState, useCallback } from 'react'
import type { TickData } from '../types'

export const useWebSocket = (url: string, onTick: (t: TickData) => void) => {
  const [state, setState] = useState({ connected: false, error: null as string | null })
  const wsRef = useRef<WebSocket | null>(null)
  const reconRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const att = useRef(0)
  const cbRef = useRef(onTick)
  useEffect(() => { cbRef.current = onTick }, [onTick])

  const connect = useCallback(() => {
    if (!url) return
    try {
      const ws = new WebSocket(url)
      ws.onopen = () => { setState({ connected: true, error: null }); att.current = 0; ws.send(JSON.stringify({ action: 'subscribe', symbol: 'EURUSD' })) }
      ws.onmessage = (e) => {
        try {
          const m = JSON.parse(e.data)
          if (m.type === 'tick') {
            const d = m.data
            cbRef.current({ price: d.price, bid: d.bid, ask: d.ask, volume: d.volume_synthetic||d.volume||1, side: d.side, timestamp: d.timestamp, symbol: d.symbol||'EURUSD' })
          }
        } catch {}
      }
      ws.onerror = () => setState(p => ({ ...p, error: 'Erro WS', connected: false }))
      ws.onclose = () => {
        setState(p => ({ ...p, connected: false }))
        if (att.current < 5) { att.current++; reconRef.current = setTimeout(connect, Math.min(1000*Math.pow(2,att.current),10000)) }
      }
      wsRef.current = ws
    } catch { setState({ connected: false, error: 'Falha' }) }
  }, [url])

  const disconnect = useCallback(() => {
    if (reconRef.current) clearTimeout(reconRef.current)
    if (wsRef.current) wsRef.current.close()
  }, [])

  useEffect(() => { connect(); return disconnect }, [connect, disconnect])
  return { ...state, connect, disconnect }
}
