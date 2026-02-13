import { useEffect, useRef, useState, useCallback } from 'react'
import type { TickData } from '../types'

interface WebSocketState {
  connected: boolean
  error: string | null
  reconnecting: boolean
}

export const useWebSocket = (
  url: string = 'ws://localhost:8000/ws',
  onTick: (tick: TickData) => void
) => {
  const [state, setState] = useState<WebSocketState>({
    connected: false,
    error: null,
    reconnecting: false,
  })

  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reconnectAttempts = useRef(0)
  const maxReconnectAttempts = 5

  const connect = useCallback(() => {
    if (!url) return

    try {
      setState(prev => ({ ...prev, reconnecting: true, error: null }))

      const ws = new WebSocket(url)

      ws.onopen = () => {
        console.log('WebSocket conectado')
        setState({
          connected: true,
          error: null,
          reconnecting: false,
        })
        reconnectAttempts.current = 0

        ws.send(JSON.stringify({
          action: 'subscribe',
          symbol: 'EURUSD'
        }))
      }

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data)

          if (message.type === 'tick') {
            const tickData = message.data

            const tick: TickData = {
              price: tickData.price,
              bid: tickData.bid,
              ask: tickData.ask,
              volume: tickData.volume_synthetic || tickData.volume,
              side: tickData.side as 'buy' | 'sell',
              timestamp: tickData.timestamp,
              symbol: tickData.symbol,
            }

            onTick(tick)
          }
        } catch (err) {
          console.error('Erro ao parse mensagem:', err)
        }
      }

      ws.onerror = () => {
        setState(prev => ({
          ...prev,
          error: 'Erro de conexão',
          connected: false,
        }))
      }

      ws.onclose = () => {
        setState(prev => ({
          ...prev,
          connected: false,
          reconnecting: false,
        }))

        if (reconnectAttempts.current < maxReconnectAttempts) {
          reconnectAttempts.current += 1
          const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 10000)

          reconnectTimeoutRef.current = setTimeout(() => {
            connect()
          }, delay)
        } else {
          setState(prev => ({
            ...prev,
            error: 'Máximo de tentativas de reconexão atingido',
          }))
        }
      }

      wsRef.current = ws

    } catch (err) {
      setState(prev => ({
        ...prev,
        error: 'Falha ao criar conexão',
        reconnecting: false,
      }))
    }
  }, [url, onTick])

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
    }
    if (wsRef.current) {
      wsRef.current.close()
    }
  }, [])

  useEffect(() => {
    connect()
    return () => disconnect()
  }, [connect, disconnect])

  return {
    ...state,
    connect,
    disconnect,
  }
}
