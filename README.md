# Imbalance Chart - Atemporal por Delta/Desequilíbrio

## O que foi corrigido

### Problemas identificados:
1. **`useClusterData.ts` ausente** - O hook principal estava faltando (erro 429 do GitHub)
2. **Conflito de tipos** - `ClusterConfig` tinha campos diferentes em `types/` vs `clusterCalculator.ts`
3. **Clusters não apareciam no gráfico** - O `time` passado ao lightweight-charts era `0` (index 0), que é inválido. Agora usa `index + 1` 
4. **Lógica de fechamento por delta** - Implementada corretamente com 3 critérios:
   - **Delta absoluto**: `|buyVolume - sellVolume| >= deltaThreshold`
   - **Imbalance %**: `|delta/totalVolume * 100| >= imbalanceThreshold%`
   - **Max ticks**: Segurança para não ter clusters infinitos
5. **WebSocket onTick** causava loop infinito de re-render - Corrigido com `useRef`

### Novos recursos:
- **Dois gráficos**: Atemporal (por cluster index) + Temporal (por timestamp) para comparação
- **Barra de progresso** do delta no cluster atual
- **Estatísticas** de fechamento por motivo (delta vs maxTicks)
- **Controle de modo** de fechamento: Delta, Imbalance ou Ambos
- **Simulação local** funciona sem backend

## Como executar

### Frontend (funciona standalone com simulação):
```bash
cd frontend
npm install
npm run dev
```
Acesse: http://localhost:5173

### Backend (opcional - para dados do MT5):
```bash
cd backend
pip install -r requirements.txt
python mt5_bridge_server.py
```

## Configurações dos clusters

| Parâmetro | Default | Descrição |
|-----------|---------|-----------|
| Delta Threshold | 300 | Delta absoluto para fechar cluster |
| Imbalance % | 70% | Percentual de desequilíbrio |
| Min Ticks | 30 | Mínimo de ticks antes de fechar por delta |
| Max Ticks | 500 | Força fechamento (segurança) |
| Close Mode | both | delta, imbalance, ou both |

## Lógica de fechamento

```
Para cada tick recebido:
  1. Atualiza OHLCV do cluster atual
  2. Acumula volumeBuy e volumeSell
  3. Calcula delta = volumeBuy - volumeSell
  4. Verifica critérios de fechamento:
     a) tickCount >= maxTicks → FECHA (segurança)
     b) tickCount >= minTicks E |delta| >= deltaThreshold → FECHA
     c) tickCount >= minTicks E |imbalance%| >= threshold → FECHA
  5. Se fechou → salva cluster, inicia novo
```
