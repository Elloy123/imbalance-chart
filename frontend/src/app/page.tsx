'use client'

import { useState, useEffect, useRef } from 'react';

// Teste simples - apenas para verificar se os botões funcionam
export default function Home() {
  const [count, setCount] = useState(0);
  const [symbol, setSymbol] = useState('EURUSD');
  const [isLive, setIsLive] = useState(false);

  console.log('🧪 [TESTE] Página renderizando, count:', count, 'symbol:', symbol, 'isLive:', isLive);

  const handleClick = () => {
    console.log('🧪 [TESTE] Botão +1 clicado!');
    setCount(c => c + 1);
  };

  const handleSymbol = (s: string) => {
    console.log('🧪 [TESTE] Símbolo clicado:', s);
    setSymbol(s);
  };

  const handleLive = () => {
    console.log('🧪 [TESTE] Live clicado!');
    setIsLive(p => !p);
  };

  const handleReset = () => {
    console.log('🧪 [TESTE] Reset clicado!');
    setCount(0);
    setSymbol('EURUSD');
    setIsLive(false);
  };

  return (
    <div style={{ 
      padding: 20, 
      background: '#0b0e14', 
      minHeight: '100vh',
      color: '#fff',
      fontFamily: 'monospace'
    }}>
      <h1 style={{ color: '#26a69a' }}>🧪 TESTE DE INTERAÇÃO</h1>
      
      <div style={{ marginBottom: 20, padding: 10, background: '#111', borderRadius: 4 }}>
        <p style={{ fontSize: 14 }}>Count: <strong>{count}</strong></p>
        <p style={{ fontSize: 14 }}>Symbol: <strong style={{ color: '#ffd740' }}>{symbol}</strong></p>
        <p style={{ fontSize: 14 }}>Is Live: <strong style={{ color: isLive ? '#ef5350' : '#26a69a' }}>{isLive ? 'SIM' : 'NÃO'}</strong></p>
      </div>

      {/* BOTÃO SIMPLES - TESTE */}
      <div style={{ marginBottom: 20 }}>
        <p style={{ color: '#888', marginBottom: 5 }}>Teste de clique simples:</p>
        <button 
          onClick={handleClick}
          style={{ 
            padding: '15px 30px', 
            fontSize: 16,
            background: '#26a69a', 
            color: '#fff', 
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer'
          }}
        >
          👆 Clique-me! (Count: {count})
        </button>
      </div>

      {/* BOTÕES DE SÍMBOLO */}
      <div style={{ marginBottom: 20 }}>
        <p style={{ color: '#888', marginBottom: 5 }}>Trocar símbolo:</p>
        <div style={{ display: 'flex', gap: 10 }}>
          {['EURUSD', 'XAUUSD', 'USTEC'].map(s => (
            <button 
              key={s}
              onClick={(e) => {
                console.log('🧪 [TESTE] Click event no botão:', s, e);
                handleSymbol(s);
              }}
              style={{ 
                padding: '15px 25px', 
                fontSize: 14,
                background: symbol === s ? '#26a69a' : '#333', 
                color: '#fff', 
                border: 'none',
                borderRadius: 4,
                cursor: 'pointer'
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* BOTÕES DE AÇÃO */}
      <div style={{ marginBottom: 20 }}>
        <p style={{ color: '#888', marginBottom: 5 }}>Ações:</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button 
            onClick={handleLive}
            style={{ 
              padding: '15px 30px', 
              fontSize: 14,
              background: isLive ? '#ef5350' : '#26a69a', 
              color: '#fff', 
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer'
            }}
          >
            {isLive ? '⏹ Parar' : '▶ Live'}
          </button>
          
          <button 
            onClick={handleReset}
            style={{ 
              padding: '15px 30px', 
              fontSize: 14,
              background: '#555', 
              color: '#fff', 
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer'
            }}
          >
            ↺ Reset
          </button>
        </div>
      </div>

      {/* SLIDER TESTE */}
      <div style={{ marginBottom: 20 }}>
        <p style={{ color: '#888', marginBottom: 5 }}>Slider:</p>
        <input 
          type="range" 
          min="0" 
          max="100" 
          value={count}
          onChange={(e) => {
            console.log('🧪 [TESTE] Slider mudou:', e.target.value);
            setCount(Number(e.target.value));
          }}
          style={{ width: 200, cursor: 'pointer' }}
        />
        <span style={{ marginLeft: 10 }}>Valor: {count}</span>
      </div>

      <div style={{ marginTop: 30, padding: 15, background: '#1a1a2e', borderRadius: 4, border: '1px solid #333' }}>
        <p style={{ fontSize: 12, color: '#888', margin: 0 }}>
          <strong style={{ color: '#fff' }}>Instruções:</strong><br/>
          1. Abra o Console (F12 → Console)<br/>
          2. Clique nos botões acima<br/>
          3. Mova o slider<br/>
          4. Veja se os logs aparecem no console
        </p>
      </div>
    </div>
  );
}
