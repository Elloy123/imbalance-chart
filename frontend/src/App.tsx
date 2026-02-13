import { useState, useEffect, useRef } from 'react';

// ==========================================
// TIPOS
// ==========================================

interface TickData {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  volume_synthetic: number;
  side: 'buy' | 'sell';
  timestamp: number;
}

interface ClusterData {
  id: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeBuy: number;
  volumeSell: number;
  volumeTotal: number;
  delta: number;
  tickCount: number;
  startTime: number;
  isClosed: boolean;
}

// ==========================================
// CONFIGURAÇÃO
// ==========================================

const SYMBOLS = [
  { name: 'EURUSD', label: 'EUR/USD', digits: 5, deltaThreshold: 50 },
  { name: 'GBPUSD', label: 'GBP/USD', digits: 5, deltaThreshold: 60 },
  { name: 'XAUUSD', label: 'XAU/USD', digits: 2, deltaThreshold: 100 },
  { name: 'USTEC', label: 'USTEC', digits: 2, deltaThreshold: 150 },
];

const BACKEND_URL = 'http://localhost:8000';
const WS_URL = 'ws://localhost:8000/ws';

// ==========================================
// COMPONENTE DE GRÁFICO
// ==========================================

function Chart({ clusters, symbol }: { clusters: ClusterData[], symbol: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const preset = SYMBOLS.find(s => s.name === symbol) || SYMBOLS[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Limpar
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const valid = clusters.filter(c => c?.high !== undefined);
    if (valid.length === 0) {
      ctx.fillStyle = '#666';
      ctx.font = '16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Clique em LIVE para iniciar', canvas.width / 2, canvas.height / 2);
      return;
    }

    const chartW = canvas.width - 80;
    const chartH = canvas.height - 60;
    const colW = Math.min(40, chartW / valid.length);

    // Range de preço
    let pH = Math.max(...valid.map(c => c.high));
    let pL = Math.min(...valid.map(c => c.low));
    const pad = (pH - pL) * 0.15 || 0.001;
    pH += pad;
    pL -= pad;

    const p2y = (p: number) => ((pH - p) / (pH - pL)) * chartH + 10;

    // Grid
    ctx.strokeStyle = '#1a1f2e';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 5; i++) {
      const y = 10 + (chartH / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartW, y);
      ctx.stroke();

      const price = pH - ((pH - pL) / 5) * i;
      ctx.fillStyle = '#555';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(price.toFixed(preset.digits), chartW + 5, y + 4);
    }

    // Desenhar clusters
    valid.forEach((c, i) => {
      const x = i * colW;
      const isBull = c.close >= c.open;
      const color = isBull ? '#26a69a' : '#ef5350';

      // Wick
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + colW / 2, p2y(c.high));
      ctx.lineTo(x + colW / 2, p2y(c.low));
      ctx.stroke();

      // Body
      const bodyTop = p2y(Math.max(c.open, c.close));
      const bodyBot = p2y(Math.min(c.open, c.close));
      const bodyH = Math.max(2, bodyBot - bodyTop);

      ctx.fillStyle = c.isClosed ? color : color + '66';
      ctx.fillRect(x + 2, bodyTop, colW - 4, bodyH);

      if (!c.isClosed) {
        ctx.strokeStyle = '#ffd740';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(x + 2, bodyTop, colW - 4, bodyH);
        ctx.setLineDash([]);
      }

      // Delta
      ctx.fillStyle = color;
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText((c.delta >= 0 ? '+' : '') + c.delta, x + colW / 2, bodyTop - 2);
    });

    // Header
    ctx.fillStyle = '#ffd740';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(preset.label, 10, 18);
    ctx.fillStyle = '#666';
    ctx.font = '10px monospace';
    ctx.fillText(`${valid.length} clusters`, 10, 32);

  }, [clusters, symbol, preset]);

  return <canvas ref={canvasRef} width={900} height={380} style={{ background: '#0a0d13', borderRadius: 4 }} />;
}

// ==========================================
// APP
// ==========================================

export default function App() {
  // Estados principais
  const [clusters, setClusters] = useState<ClusterData[]>([]);
  const [currentCluster, setCurrentCluster] = useState<ClusterData | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [symbol, setSymbol] = useState('EURUSD');
  const [threshold, setThreshold] = useState(50);
  const [ticks, setTicks] = useState(0);

  // Status de conexão
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [mt5Status, setMt5Status] = useState(false);

  // Refs para evitar loops
  const wsRef = useRef<WebSocket | null>(null);
  const clusterRef = useRef<ClusterData | null>(null);
  const clusterIdRef = useRef(1);
  const thresholdRef = useRef(50);
  const symbolRef = useRef('EURUSD');

  const preset = SYMBOLS.find(s => s.name === symbol) || SYMBOLS[0];

  // Sincronizar refs
  useEffect(() => { thresholdRef.current = threshold; }, [threshold]);
  useEffect(() => { symbolRef.current = symbol; }, [symbol]);

  // ==========================================
  // PROCESSAR TICK
  // ==========================================

  const processTick = (tick: TickData) => {
    const vol = Math.round(tick.volume_synthetic || 1);
    const th = thresholdRef.current;

    if (!clusterRef.current) {
      clusterRef.current = {
        id: clusterIdRef.current++,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        volumeBuy: tick.side === 'buy' ? vol : 0,
        volumeSell: tick.side === 'sell' ? vol : 0,
        volumeTotal: vol,
        delta: tick.side === 'buy' ? vol : -vol,
        tickCount: 1,
        startTime: tick.timestamp,
        isClosed: false,
      };
    } else {
      const c = clusterRef.current;
      c.high = Math.max(c.high, tick.price);
      c.low = Math.min(c.low, tick.price);
      c.close = tick.price;
      c.tickCount++;
      c.volumeTotal += vol;
      if (tick.side === 'buy') { c.volumeBuy += vol; c.delta += vol; }
      else { c.volumeSell += vol; c.delta -= vol; }
    }

    // Fechar cluster?
    if (Math.abs(clusterRef.current.delta) >= th) {
      clusterRef.current.isClosed = true;
      setClusters(prev => [...prev.slice(-80), { ...clusterRef.current! }]);
      clusterRef.current = null;
      setCurrentCluster(null);
    } else {
      setCurrentCluster({ ...clusterRef.current });
    }

    setTicks(t => t + 1);
  };

  // ==========================================
  // WEBSOCKET - Conexão simples
  // ==========================================

  useEffect(() => {
    // Limpar conexão existente
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    if (!isLive) {
      setWsStatus('disconnected');
      return;
    }

    setWsStatus('connecting');
    console.log('🔌 Conectando...');

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('✅ Conectado!');
      setWsStatus('connected');
    };

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'connected') {
          setMt5Status(msg.data.mt5_connected);
        } else if (msg.type === 'tick') {
          processTick(msg.data);
        }
      } catch (err) {
        console.error('Erro:', err);
      }
    };

    ws.onerror = () => console.error('❌ Erro WS');
    ws.onclose = () => {
      console.log('🔌 Desconectado');
      setWsStatus('disconnected');
      wsRef.current = null;
    };

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [isLive]); // APENAS isLive como dependência

  // ==========================================
  // CARREGAR HISTÓRICO
  // ==========================================

  const loadHistory = async (hours: number) => {
    try {
      const res = await fetch(`${BACKEND_URL}/history/${symbol}?hours=${hours}`);
      const data = await res.json();

      if (data.ticks?.length > 0) {
        setClusters([]);
        setCurrentCluster(null);
        clusterRef.current = null;
        clusterIdRef.current = 1;

        data.ticks.forEach((t: TickData) => processTick(t));
        console.log(`✅ ${data.ticks.length} ticks carregados`);
      }
    } catch (e) {
      console.error('Erro histórico:', e);
    }
  };

  // ==========================================
  // TROCAR SÍMBOLO
  // ==========================================

  const switchSymbol = async (sym: string) => {
    setSymbol(sym);
    setClusters([]);
    setCurrentCluster(null);
    clusterRef.current = null;
    clusterIdRef.current = 1;
    setTicks(0);

    const p = SYMBOLS.find(s => s.name === sym);
    if (p) setThreshold(p.deltaThreshold);

    // Avisar backend
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'switch_symbol', symbol: sym }));
    }
    fetch(`${BACKEND_URL}/switch_symbol/${sym}`, { method: 'POST' }).catch(() => {});
  };

  // ==========================================
  // RESET
  // ==========================================

  const reset = () => {
    setClusters([]);
    setCurrentCluster(null);
    clusterRef.current = null;
    clusterIdRef.current = 1;
    setTicks(0);
  };

  // ==========================================
  // RENDER
  // ==========================================

  const allClusters = [
    ...clusters.filter(c => c?.high !== undefined),
    ...(currentCluster && currentCluster.high !== undefined ? [currentCluster] : [])
  ];

  return (
    <div style={{ padding: 16, background: '#0b0e14', minHeight: '100vh', color: '#fff', fontFamily: 'monospace' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ color: '#26a69a', margin: 0, fontSize: 20 }}>📊 Imbalance Chart - MT5</h1>
        <div style={{ display: 'flex', gap: 10 }}>
          <span style={{
            padding: '4px 10px',
            background: wsStatus === 'connected' ? '#26a69a22' : '#ef535022',
            border: `1px solid ${wsStatus === 'connected' ? '#26a69a' : '#ef5350'}`,
            borderRadius: 4,
            fontSize: 11,
            color: wsStatus === 'connected' ? '#26a69a' : '#ef5350'
          }}>
            {wsStatus === 'connected' ? '🟢 WS' : wsStatus === 'connecting' ? '🟡 Conectando...' : '🔴 WS'}
          </span>
          <span style={{
            padding: '4px 10px',
            background: mt5Status ? '#26a69a22' : '#ffd74022',
            border: `1px solid ${mt5Status ? '#26a69a' : '#ffd740'}`,
            borderRadius: 4,
            fontSize: 11,
            color: mt5Status ? '#26a69a' : '#ffd740'
          }}>
            {mt5Status ? '✅ MT5' : '⚠️ SIM'}
          </span>
          <span style={{ color: '#666', fontSize: 11 }}>Ticks: {ticks}</span>
        </div>
      </div>

      {/* Símbolos */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {SYMBOLS.map(s => (
          <button
            key={s.name}
            onClick={() => switchSymbol(s.name)}
            style={{
              padding: '8px 14px',
              background: symbol === s.name ? '#26a69a' : '#1a1f2e',
              color: symbol === s.name ? '#fff' : '#888',
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: symbol === s.name ? 'bold' : 'normal'
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Controles */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 12, alignItems: 'center' }}>
        <span style={{ color: '#666', fontSize: 11 }}>Δ:</span>
        <input
          type="range"
          min="10"
          max="500"
          value={threshold}
          onChange={e => setThreshold(Number(e.target.value))}
          style={{ width: 80, accentColor: '#26a69a' }}
        />
        <span style={{ color: '#26a69a', fontSize: 12, width: 30 }}>{threshold}</span>

        <span style={{ color: '#666', fontSize: 11, marginLeft: 10 }}>Hist:</span>
        {[1, 2, 4].map(h => (
          <button
            key={h}
            onClick={() => loadHistory(h)}
            disabled={!mt5Status}
            style={{
              padding: '5px 10px',
              background: mt5Status ? '#1a1f2e' : '#111',
              color: mt5Status ? '#fff' : '#444',
              border: '1px solid #2a2e39',
              borderRadius: 4,
              cursor: mt5Status ? 'pointer' : 'not-allowed',
              fontSize: 11
            }}
          >
            {h}h
          </button>
        ))}

        <button
          onClick={() => setIsLive(!isLive)}
          style={{
            padding: '8px 20px',
            background: isLive ? '#ef5350' : '#26a69a',
            color: '#fff',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            fontWeight: 'bold',
            fontSize: 12,
            marginLeft: 10
          }}
        >
          {isLive ? '⏹ PARAR' : '▶ LIVE'}
        </button>

        <button
          onClick={reset}
          style={{
            padding: '8px 14px',
            background: '#1a1f2e',
            color: '#888',
            border: '1px solid #2a2e49',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 12
          }}
        >
          ↺
        </button>
      </div>

      {/* Status */}
      <div style={{
        marginBottom: 12,
        padding: 10,
        background: '#111520',
        borderRadius: 4,
        display: 'flex',
        gap: 20,
        alignItems: 'center',
        fontSize: 12
      }}>
        <span>📊 <strong style={{ color: '#ffd740' }}>{preset.label}</strong></span>
        <span>Clusters: {clusters.length}</span>
        {currentCluster && (
          <>
            <span style={{ color: '#ffd740' }}>🔄 #{currentCluster.id}</span>
            <span>Δ: <strong style={{ color: currentCluster.delta >= 0 ? '#26a69a' : '#ef5350' }}>
              {currentCluster.delta >= 0 ? '+' : ''}{currentCluster.delta}
            </strong></span>
            <div style={{
              flex: 1,
              background: '#1a1f2e',
              borderRadius: 2,
              height: 6,
              maxWidth: 150
            }}>
              <div style={{
                background: currentCluster.delta >= 0 ? '#26a69a' : '#ef5350',
                height: '100%',
                width: `${Math.min(100, (Math.abs(currentCluster.delta) / threshold) * 100)}%`,
                borderRadius: 2
              }} />
            </div>
          </>
        )}
      </div>

      {/* Gráfico */}
      <Chart clusters={allClusters} symbol={symbol} />

      {/* Preço */}
      {currentCluster && (
        <div style={{
          marginTop: 10,
          padding: 10,
          background: '#111520',
          borderRadius: 4,
          fontSize: 12,
          display: 'flex',
          gap: 20
        }}>
          <span>Preço: <strong style={{
            color: currentCluster.close >= currentCluster.open ? '#26a69a' : '#ef5350',
            fontSize: 16
          }}>
            {currentCluster.close.toFixed(preset.digits)}
          </strong></span>
          <span style={{ color: '#666' }}>
            H: {currentCluster.high.toFixed(preset.digits)} L: {currentCluster.low.toFixed(preset.digits)}
          </span>
          <span style={{ color: '#666' }}>Vol: {currentCluster.volumeTotal}</span>
        </div>
      )}
    </div>
  );
}
