import React from 'react'
import { ImbalanceChart } from './components/ImbalanceChart'

function App() {
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0b0e14',
      padding: '20px',
      boxSizing: 'border-box',
    }}>
      <ImbalanceChart 
        symbol="EURUSD" 
        height={600}
        initialConfig={{
          imbalanceThreshold: 70,
          minTicksPerCluster: 10,
          maxClusterSize: 500,
        }}
      />
    </div>
  )
}

export default App
