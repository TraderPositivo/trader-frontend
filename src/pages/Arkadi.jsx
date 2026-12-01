import { useState, useEffect, useCallback } from 'react'

// ── helpers ────────────────────────────────────────────────────────────────
const RISCO_MAX   = 250
const STOP_DIA    = 500
const STOP_MESA   = 2500
const META_DIA    = 750
const TETO_DIA    = 1500
const META_SEMANA = 2500
const META_CICLO  = 10000
const STOP_SEMANA = 1250
const MIN_SCALP   = 50
const MIN_STOP    = 60
const MAX_CONT    = 20
const PT          = 0.20            // R$ por ponto por contrato (WIN)

function fmtR(v, sign = false) {
  const s = sign && v > 0 ? '+' : ''
  return `${s}R$ ${Math.abs(v).toFixed(0)}`
}
function pct(cur, max) { return Math.min(100, Math.max(0, (cur / max) * 100)) }

function defState() {
  return {
    fase: 'exame',
    pregoes: 0,
    dayResult: 0,
    weekResult: 0,
    cycleResult: 0,
    consecutive: 0,
    trades: [],
  }
}

function load() {
  try { const s = localStorage.getItem('arkadi_v2'); return s ? JSON.parse(s) : defState() } catch { return defState() }
}
function save(s) { try { localStorage.setItem('arkadi_v2', JSON.stringify(s)) } catch {} }

// ── estilos base ───────────────────────────────────────────────────────────
const wrap = {
  maxWidth: 1100, margin: '0 auto', padding: '24px 20px',
}
const card = (extra = {}) => ({
  background: 'var(--bg2)', border: '1px solid var(--border)',
  borderRadius: '12px', ...extra,
})
const inp = {
  width: '100%', padding: '9px 11px', borderRadius: '7px', fontSize: '13px',
  background: 'var(--bg3)', border: '1px solid var(--border2)', color: 'var(--txt)',
  outline: 'none', boxSizing: 'border-box',
}
const lbl = { fontSize: '10px', fontWeight: 700, letterSpacing: '.5px',
  textTransform: 'uppercase', color: 'var(--txt3)', display: 'block', marginBottom: 4 }
const btn = (color = 'var(--gold)') => ({
  padding: '9px 18px', borderRadius: '7px', fontSize: '12px', fontWeight: 700,
  border: 'none', background: color, color: color === 'var(--gold)' ? '#0c0c0e' : 'var(--txt)',
  cursor: 'pointer',
})
const SH = {
  padding: '12px 16px', borderBottom: '1px solid var(--border)',
  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
}
const stitle = { fontSize: '11px', fontWeight: 700, letterSpacing: '.6px', textTransform: 'uppercase', color: 'var(--txt2)' }

// ── componente KPI ─────────────────────────────────────────────────────────
function KPI({ label, value, sub, color, barPct }) {
  return (
    <div style={{ ...card({ padding: '14px', position: 'relative', overflow: 'hidden' }) }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: color }} />
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase', color: 'var(--txt3)', marginBottom: 5 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: 'var(--txt3)', marginTop: 3 }}>{sub}</div>}
      {barPct != null && (
        <div style={{ height: 3, background: 'var(--border)', borderRadius: 2, marginTop: 8 }}>
          <div style={{ height: '100%', width: `${barPct}%`, background: color, borderRadius: 2, transition: 'width .4s' }} />
        </div>
      )}
    </div>
  )
}

// ── componente Alerta ──────────────────────────────────────────────────────
function Alert({ type, msg }) {
  const cfg = {
    red:    { bg: 'var(--red-bg)',    bd: 'var(--red-bd)',    c: 'var(--red)',    icon: '🛑' },
    yellow: { bg: 'var(--gold-bg)',   bd: 'var(--gold-bd)',   c: 'var(--yellow)', icon: '⚠️' },
    green:  { bg: 'var(--green-bg)',  bd: 'var(--green-bd)',  c: 'var(--green)',  icon: '✅' },
  }[type]
  return (
    <div style={{
      padding: '9px 13px', borderRadius: 8, border: `1px solid ${cfg.bd}`,
      background: cfg.bg, color: cfg.c, fontSize: 12, display: 'flex', gap: 8, alignItems: 'flex-start',
    }}>
      <span>{cfg.icon}</span><span>{msg}</span>
    </div>
  )
}

// ── LimitBar ───────────────────────────────────────────────────────────────
function LimitBar({ name, cur, max, color }) {
  const p = pct(cur, max)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
        <span style={{ color: 'var(--txt2)', fontWeight: 600 }}>{name}</span>
        <span style={{ color, fontVariantNumeric: 'tabular-nums' }}>{fmtR(cur)} / {fmtR(max)}</span>
      </div>
      <div style={{ height: 5, background: 'var(--border)', borderRadius: 3 }}>
        <div style={{ height: '100%', width: `${p}%`, background: color, borderRadius: 3, transition: 'width .4s' }} />
      </div>
    </div>
  )
}

// ── tabs ───────────────────────────────────────────────────────────────────
const TABS = ['Painel', 'Lançar', 'Calculadora', 'Regras']

export default function Arkadi() {
  const [st, setSt] = useState(load)
  const [tab, setTab] = useState(0)

  // form
  const [hora,   setHora]   = useState('')
  const [dir,    setDir]    = useState('COMPRA')
  const [cont,   setCont]   = useState('')
  const [stop,   setStop]   = useState('')
  const [alvo,   setAlvo]   = useState('')
  const [result, setResult] = useState('')
  const [obs,    setObs]    = useState('')

  // calc
  const [cStop,  setCStop]  = useState('')
  const [cAlvo,  setCAlvo]  = useState('')

  useEffect(() => { save(st) }, [st])

  // ── derivados ──────────────────────────────────────────────────────────
  const wins   = st.trades.filter(t => (t.result ?? 0) > 0)
  const losses = st.trades.filter(t => (t.result ?? 0) < 0)
  const avgWin = wins.length   ? wins.reduce((a,t)   => a + (t.result ?? 0), 0) / wins.length   : 0
  const avgLoss= losses.length ? Math.abs(losses.reduce((a,t) => a + (t.result ?? 0), 0)) / losses.length : 0
  const payoff = avgLoss > 0 ? avgWin / avgLoss : 0
  const acerto = st.trades.length ? wins.length / st.trades.length * 100 : 0
  const expectativa = st.trades.length ? (acerto/100 * avgWin) - ((1-acerto/100) * avgLoss) : 0

  // ── alertas ────────────────────────────────────────────────────────────
  const alerts = []
  if (st.dayResult <= -STOP_DIA)
    alerts.push({ type: 'red', msg: `STOP PESSOAL atingido (R$ 500). Feche a plataforma.` })
  else if (st.dayResult <= -STOP_DIA * 0.8)
    alerts.push({ type: 'yellow', msg: `Faltam ${fmtR(STOP_DIA + st.dayResult)} para o stop pessoal.` })

  if (st.dayResult <= -STOP_MESA)
    alerts.push({ type: 'red', msg: `STOP DA MESA (R$ 2.500). Conta bloqueada pelo resto do dia.` })

  if (st.fase === 'exame' && st.dayResult >= 4500)
    alerts.push({ type: 'yellow', msg: `Próximo de R$ 4.999/dia (regra dos 50%). Reduza ou encerre.` })
  if (st.fase === 'simulador' && st.dayResult >= TETO_DIA)
    alerts.push({ type: 'yellow', msg: `Teto do dia (R$ 1.500) atingido. Encerre ou opere com lucro protegido.` })
  if (st.consecutive >= 3)
    alerts.push({ type: 'red', msg: `3 perdas seguidas — regra: parar o dia.` })
  else if (st.consecutive === 2)
    alerts.push({ type: 'yellow', msg: `2 perdas consecutivas. Próxima perda = encerrar.` })
  if (st.dayResult >= META_DIA && !alerts.some(a => a.type === 'red'))
    alerts.push({ type: 'green', msg: `Meta do dia (R$ 750) atingida. Opere só com lucro protegido.` })
  if (st.weekResult <= -STOP_SEMANA)
    alerts.push({ type: 'yellow', msg: `Stop semanal (R$ 1.250) — metade dos contratos até fechar semana positiva.` })
  if (!alerts.length)
    alerts.push({ type: 'green', msg: `Tudo dentro dos limites.` })

  // ── live calc ──────────────────────────────────────────────────────────
  const lc_cont   = parseInt(cont)   || 0
  const lc_stop   = parseInt(stop)   || 0
  const lc_alvo   = parseInt(alvo)   || 0
  const lc_risco  = lc_cont * lc_stop * PT
  const lc_rr     = lc_stop > 0 ? lc_alvo / lc_stop : 0
  const lc_ok     = lc_risco <= RISCO_MAX && lc_stop >= MIN_STOP && lc_rr >= 2

  // ── add trade ──────────────────────────────────────────────────────────
  function addTrade() {
    if (!lc_cont || !lc_stop || !lc_alvo) return alert('Preencha contratos, stop e alvo.')
    if (lc_stop < MIN_STOP)   return alert(`Stop mínimo: ${MIN_STOP} pts.`)
    if (lc_rr < 2)            return alert(`Alvo deve ser ≥ 2× o stop (RR mínimo 1:2).`)
    if (lc_risco > RISCO_MAX) return alert(`Risco excede R$ 250. Reduza contratos ou stop.`)

    const r = result !== '' ? parseFloat(result) : undefined
    const trade = {
      id: Date.now(),
      hora: hora || new Date().toTimeString().slice(0,5),
      dir, contratos: lc_cont, stop: lc_stop, alvo: lc_alvo,
      risco: lc_risco, rrPlan: lc_rr, result: r, obs,
    }

    setSt(prev => {
      const cons = r !== undefined ? (r < 0 ? prev.consecutive + 1 : 0) : prev.consecutive
      return {
        ...prev,
        trades: [...prev.trades, trade],
        dayResult:   prev.dayResult   + (r ?? 0),
        weekResult:  prev.weekResult  + (r ?? 0),
        cycleResult: prev.cycleResult + (r ?? 0),
        consecutive: cons,
      }
    })
    setCont(''); setStop(''); setAlvo(''); setResult(''); setObs(''); setHora('')
    setTab(0)
  }

  // ── fechar pregão ──────────────────────────────────────────────────────
  function closeDay() {
    if (!confirm('Fechar o pregão? O resultado do dia é preservado.')) return
    setSt(prev => ({
      ...prev, pregoes: prev.pregoes + 1, dayResult: 0, trades: [], consecutive: 0,
    }))
  }

  function resetDay() {
    if (!confirm('Zerar o dia SEM contar o pregão? Use só se errou no lançamento.')) return
    setSt(prev => ({ ...prev, dayResult: 0, trades: [], consecutive: 0 }))
  }

  // ── calculadora posição ────────────────────────────────────────────────
  const cs = parseInt(cStop) || 0
  const ca = parseInt(cAlvo) || 0
  const cmx = cs > 0 ? Math.min(MAX_CONT, Math.floor(RISCO_MAX / (cs * PT))) : 0
  const cr  = cmx * cs * PT
  const crr = cs > 0 && ca > 0 ? ca / cs : 0
  const cg  = cmx * ca * PT

  // ── cor por sinal ──────────────────────────────────────────────────────
  function sigColor(v) { return v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--txt2)' }
  function rrColor(v)  { return v >= 2 ? 'var(--green)' : v >= 1.5 ? 'var(--yellow)' : 'var(--red)' }

  const faseLabel = { exame: 'EXAME • DEZ/26', simulador: 'SIMULADOR • JAN/27', transicao: 'TRANSIÇÃO • FEV/27', real: 'CONTA REAL • ABR/27' }
  const fases = ['exame','simulador','transicao','real']

  // ── avg RR realizado ───────────────────────────────────────────────────
  const tradesComResult = st.trades.filter(t => t.result !== undefined)
  const avgRR = tradesComResult.length
    ? tradesComResult.reduce((a,t) => a + (t.risco > 0 ? Math.abs(t.result) / t.risco : 0), 0) / tradesComResult.length
    : 0

  // checklist do dia
  const checks = [
    ['Respeitou stop pessoal (R$ 500)', st.dayResult > -STOP_DIA],
    ['RR médio ≥ 1,5', avgRR >= 1.5 || tradesComResult.length === 0],
    ['Sem 3 perdas seguidas', st.consecutive < 3],
    ['Dentro do teto do dia (R$ 1.500)', st.dayResult <= TETO_DIA],
    [`Pregões no ciclo ≥ 10`, st.pregoes >= 10],
  ]

  return (
    <div style={wrap}>
      {/* ── cabeçalho ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.3px' }}>
            🛡️ Arkadi <span style={{ color: 'var(--gold)' }}>Infinity 50</span>
          </h1>
          <p style={{ fontSize: 11, color: 'var(--txt3)', marginTop: 2 }}>WIN — Day Trade — Margem R$ 10.000 — Uso exclusivo admin</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 10, color: 'var(--txt3)' }}>Fase:</span>
          <select
            value={st.fase}
            onChange={e => setSt(p => ({ ...p, fase: e.target.value }))}
            style={{ ...inp, width: 'auto', fontSize: 11, padding: '5px 9px', fontWeight: 700, color: 'var(--yellow)' }}
          >
            {fases.map(f => <option key={f} value={f}>{faseLabel[f]}</option>)}
          </select>
        </div>
      </div>

      {/* ── tabs ── */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 20, gap: 2 }}>
        {TABS.map((t, i) => (
          <button key={t} onClick={() => setTab(i)} style={{
            padding: '8px 16px', fontSize: 12, fontWeight: 700, border: 'none', background: 'none',
            cursor: 'pointer', borderBottom: `2px solid ${tab === i ? 'var(--gold)' : 'transparent'}`,
            color: tab === i ? 'var(--gold)' : 'var(--txt3)', marginBottom: -1, transition: 'color .15s',
          }}>{t}</button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          TAB 0 — PAINEL
      ══════════════════════════════════════════════════════════════════ */}
      {tab === 0 && (
        <>
          {/* KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 14 }}>
            <KPI label="Resultado dia"    value={fmtR(st.dayResult, true)}    color={sigColor(st.dayResult)}    sub="meta R$750 | teto R$1.500" barPct={pct(Math.abs(st.dayResult), TETO_DIA)} />
            <KPI label="Resultado semana" value={fmtR(st.weekResult, true)}   color={sigColor(st.weekResult)}   sub="meta R$2.500"              barPct={pct(Math.max(0,st.weekResult), META_SEMANA)} />
            <KPI label="Resultado ciclo"  value={fmtR(st.cycleResult, true)}  color={sigColor(st.cycleResult)}  sub="meta R$10.000"             barPct={pct(Math.max(0,st.cycleResult), META_CICLO)} />
            <KPI label="Pregões ciclo"    value={st.pregoes}                   color={st.pregoes >= 10 ? 'var(--green)' : 'var(--yellow)'} sub="mínimo 10 para repasse" barPct={pct(st.pregoes, 10)} />
            <KPI label="Taxa de acerto"   value={`${acerto.toFixed(0)}%`}      color={acerto >= 50 ? 'var(--green)' : acerto >= 40 ? 'var(--yellow)' : 'var(--red)'} sub={`${wins.length}W / ${losses.length}L`} barPct={acerto} />
            <KPI label="Payoff"           value={`${payoff.toFixed(2)}×`}      color={payoff >= 2 ? 'var(--green)' : payoff >= 1.5 ? 'var(--yellow)' : 'var(--red)'} sub="ganho médio / perda média" barPct={pct(payoff, 3)} />
            <KPI label="Expect./trade"    value={fmtR(expectativa, true)}      color={expectativa > 0 ? 'var(--green)' : 'var(--red)'} sub="edge real" />
            <KPI label="Perda consecutiva" value={st.consecutive}             color={st.consecutive >= 3 ? 'var(--red)' : st.consecutive === 2 ? 'var(--yellow)' : 'var(--green)'} sub="limite: 3 → para o dia" barPct={pct(st.consecutive, 3)} />
          </div>

          {/* Alertas */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
            {alerts.map((a, i) => <Alert key={i} {...a} />)}
          </div>

          {/* Limites do dia */}
          <div style={card({ marginBottom: 14 })}>
            <div style={SH}><span style={stitle}>Limites do dia</span><span style={{ fontSize: 11, color: 'var(--txt3)' }}>{new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}</span></div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <LimitBar name="Stop pessoal dia" cur={Math.max(0,-st.dayResult)} max={500}  color={-st.dayResult > 400 ? 'var(--red)' : 'var(--green)'} />
              <LimitBar name="Stop mesa dia"    cur={Math.max(0,-st.dayResult)} max={2500} color={-st.dayResult > 2000 ? 'var(--red)' : 'var(--txt2)'} />
              <LimitBar name="Teto dia pessoal" cur={Math.max(0,st.dayResult)}  max={st.fase === 'exame' ? 4999 : TETO_DIA} color="var(--gold)" />
              <LimitBar name="Meta semana"      cur={Math.max(0,st.weekResult)} max={2500} color="var(--green)" />
              <LimitBar name="Meta ciclo"       cur={Math.max(0,st.cycleResult)} max={10000} color="var(--yellow)" />
            </div>
          </div>

          {/* Trades do dia */}
          <div style={card({ marginBottom: 14 })}>
            <div style={SH}>
              <span style={stitle}>Trades do dia</span>
              <span style={{ fontSize: 11, color: 'var(--txt3)' }}>{st.trades.length} operações</span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              {st.trades.length === 0
                ? <div style={{ padding: '24px', textAlign: 'center', color: 'var(--txt3)', fontSize: 12 }}>Nenhum trade registrado hoje</div>
                : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
                    <thead>
                      <tr>
                        {['#','Hora','Dir','Cont','Stop','Risco','Alvo','RR plan','Result','RR real','Status'].map(h => (
                          <th key={h} style={{ textAlign: 'left', fontSize: 10, fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase', color: 'var(--txt3)', padding: '10px 12px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {st.trades.map((t, i) => {
                        const rr = t.risco > 0 && t.result !== undefined ? Math.abs(t.result) / t.risco : 0
                        const status = t.result === undefined ? 'ABERTO' : t.result > 0 ? 'WIN' : t.result < 0 ? 'LOSS' : 'B/E'
                        const sc = { WIN: 'var(--green)', LOSS: 'var(--red)', 'B/E': 'var(--txt2)', ABERTO: 'var(--yellow)' }[status]
                        return (
                          <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: 'var(--txt3)' }}>{i+1}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' }}>{t.hora}</td>
                            <td style={{ padding: '9px 12px' }}>
                              <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: t.dir === 'COMPRA' ? 'var(--green-bg)' : 'var(--red-bg)', color: t.dir === 'COMPRA' ? 'var(--green)' : 'var(--red)' }}>{t.dir}</span>
                            </td>
                            <td style={{ padding: '9px 12px', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{t.contratos}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{t.stop}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: t.risco > RISCO_MAX ? 'var(--red)' : 'var(--txt)', fontVariantNumeric: 'tabular-nums' }}>{fmtR(t.risco)}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{t.alvo}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: rrColor(t.rrPlan), fontVariantNumeric: 'tabular-nums' }}>{t.rrPlan.toFixed(1)}:1</td>
                            <td style={{ padding: '9px 12px', fontSize: 13, fontWeight: 700, color: sigColor(t.result ?? 0), fontVariantNumeric: 'tabular-nums' }}>{t.result !== undefined ? fmtR(t.result, true) : '—'}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: rrColor(rr), fontVariantNumeric: 'tabular-nums' }}>{rr > 0 ? `${rr.toFixed(1)}:1` : '—'}</td>
                            <td style={{ padding: '9px 12px' }}>
                              <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 4, color: sc, background: `${sc}22` }}>{status}</span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )
              }
            </div>
          </div>

          {/* Resumo */}
          <div style={card()}>
            <div style={SH}><span style={stitle}>Resumo do pregão</span></div>
            <div style={{ padding: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 14 }}>
                {[
                  ['Resultado dia', fmtR(st.dayResult, true), sigColor(st.dayResult)],
                  ['Falta meta semana', fmtR(Math.max(0, META_SEMANA - st.weekResult)), 'var(--yellow)'],
                  ['RR médio realizado', avgRR > 0 ? `${avgRR.toFixed(2)}:1` : '—', rrColor(avgRR)],
                  ['Trades / Win / Loss', `${st.trades.length} / ${wins.length} / ${losses.length}`, 'var(--txt2)'],
                ].map(([l, v, c]) => (
                  <div key={l} style={{ background: 'var(--bg3)', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontSize: 10, color: 'var(--txt3)', fontWeight: 600, letterSpacing: '.4px', textTransform: 'uppercase', marginBottom: 3 }}>{l}</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: c, fontVariantNumeric: 'tabular-nums' }}>{v}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {checks.map(([txt, ok]) => (
                  <div key={txt} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: ok ? 'var(--green)' : 'var(--red)' }}>
                    <span>{ok ? '✅' : '❌'}</span>
                    <span>{txt}: <strong>{ok ? 'SIM' : 'NÃO'}</strong></span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <button style={btn('var(--gold)')} onClick={closeDay}>Fechar pregão</button>
                <button style={{ ...btn('transparent'), border: '1px solid var(--border2)', color: 'var(--txt3)' }} onClick={resetDay}>Zerar (sem contar)</button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          TAB 1 — LANÇAR
      ══════════════════════════════════════════════════════════════════ */}
      {tab === 1 && (
        <div style={card()}>
          <div style={SH}><span style={stitle}>Registrar operação</span></div>
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div><label style={lbl}>Horário</label><input type="time" value={hora} onChange={e => setHora(e.target.value)} style={inp} /></div>
              <div>
                <label style={lbl}>Direção</label>
                <select value={dir} onChange={e => setDir(e.target.value)} style={inp}>
                  <option value="COMPRA">COMPRA (Long)</option>
                  <option value="VENDA">VENDA (Short)</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <div><label style={lbl}>Contratos</label><input type="number" placeholder="ex: 10" min="1" max={MAX_CONT} value={cont} onChange={e => setCont(e.target.value)} style={inp} /></div>
              <div><label style={lbl}>Stop (pts)</label><input type="number" placeholder={`mín ${MIN_STOP} pts`} min={MIN_STOP} value={stop} onChange={e => setStop(e.target.value)} style={inp} /></div>
              <div><label style={lbl}>Alvo (pts)</label><input type="number" placeholder="mín 2× stop" value={alvo} onChange={e => setAlvo(e.target.value)} style={inp} /></div>
            </div>

            {/* live calc */}
            {(lc_cont > 0 || lc_stop > 0) && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, background: 'var(--bg3)', borderRadius: 8, padding: '12px 14px' }}>
                <div>
                  <div style={{ fontSize: 10, color: 'var(--txt3)', marginBottom: 2 }}>Risco R$</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: lc_risco > RISCO_MAX ? 'var(--red)' : 'var(--green)', fontVariantNumeric: 'tabular-nums' }}>{lc_risco > 0 ? fmtR(lc_risco) : '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: 'var(--txt3)', marginBottom: 2 }}>RR planejado</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: rrColor(lc_rr), fontVariantNumeric: 'tabular-nums' }}>{lc_rr > 0 ? `${lc_rr.toFixed(1)}:1` : '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: 'var(--txt3)', marginBottom: 2 }}>Status</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: lc_ok ? 'var(--green)' : 'var(--red)' }}>
                    {lc_risco > RISCO_MAX ? '⚠️ Risco alto' : lc_stop < MIN_STOP && lc_stop > 0 ? '⚠️ Stop < 60 pts' : lc_rr < 2 && lc_rr > 0 ? '⚠️ RR < 1:2' : lc_ok ? '✅ OK' : '—'}
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div><label style={lbl}>Resultado R$ (opcional)</label><input type="number" placeholder="ex: 320 ou -250" value={result} onChange={e => setResult(e.target.value)} style={inp} /></div>
              <div><label style={lbl}>Observação</label><input type="text" placeholder="setup, erro..." value={obs} onChange={e => setObs(e.target.value)} style={inp} /></div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button style={btn('var(--gold)')} onClick={addTrade}>Registrar</button>
              <button style={{ ...btn('transparent'), border: '1px solid var(--border2)', color: 'var(--txt3)' }} onClick={() => setTab(0)}>Ver painel</button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          TAB 2 — CALCULADORA
      ══════════════════════════════════════════════════════════════════ */}
      {tab === 2 && (
        <>
          <div style={card({ marginBottom: 14 })}>
            <div style={SH}><span style={stitle}>Calculadora de posição</span></div>
            <div style={{ padding: 20 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                <div><label style={lbl}>Stop (pts WIN)</label><input type="number" placeholder="ex: 80" min={MIN_SCALP} value={cStop} onChange={e => setCStop(e.target.value)} style={inp} /></div>
                <div><label style={lbl}>Alvo (pts WIN)</label><input type="number" placeholder="ex: 160" value={cAlvo} onChange={e => setCAlvo(e.target.value)} style={inp} /></div>
              </div>
              {cmx > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, background: 'var(--bg3)', borderRadius: 8, padding: '14px' }}>
                  {[
                    ['Contratos', cmx, 'var(--gold)'],
                    ['Risco R$', fmtR(cr), cr <= RISCO_MAX ? 'var(--green)' : 'var(--red)'],
                    ['RR planejado', crr > 0 ? `${crr.toFixed(1)}:1` : '—', rrColor(crr)],
                    ['Ganho máx R$', ca > 0 ? fmtR(cg) : '—', 'var(--green)'],
                  ].map(([l, v, c]) => (
                    <div key={l}>
                      <div style={{ fontSize: 10, color: 'var(--txt3)', marginBottom: 3 }}>{l}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: c, fontVariantNumeric: 'tabular-nums' }}>{v}</div>
                    </div>
                  ))}
                </div>
              )}
              {cs > 0 && cs < MIN_STOP && (
                <div style={{ marginTop: 10 }}>
                  <Alert type="yellow" msg={`Stop abaixo de ${MIN_STOP} pts — mínimo de scalp da mesa é ${MIN_SCALP} pts e stop técnico mínimo é ${MIN_STOP} pts.`} />
                </div>
              )}
            </div>
          </div>

          <div style={card()}>
            <div style={SH}><span style={stitle}>Regra de parcial</span></div>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                ['1R atingido', 'Feche 50% → stop para o zero a zero'],
                ['2R atingido', 'Feche mais 25% → stop em 1R'],
                ['3R atingido', 'Feche o restante ou trail'],
              ].map(([t, d]) => (
                <div key={t} style={{ display: 'flex', gap: 10, fontSize: 13 }}>
                  <span style={{ color: 'var(--gold)', fontWeight: 700, minWidth: 90 }}>{t}:</span>
                  <span style={{ color: 'var(--txt2)' }}>{d}</span>
                </div>
              ))}
              <div style={{ marginTop: 4, padding: '8px 12px', background: 'var(--bg3)', borderRadius: 7, fontSize: 11, color: 'var(--txt3)' }}>
                Scalp mínimo: {MIN_SCALP} pts WIN. Stop técnico mínimo: {MIN_STOP} pts.
              </div>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          TAB 3 — REGRAS
      ══════════════════════════════════════════════════════════════════ */}
      {tab === 3 && (
        <>
          <div style={card({ marginBottom: 14 })}>
            <div style={SH}><span style={stitle}>Regras da mesa (invioláveis)</span></div>
            <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
              {[
                ['🚫','red', 'Stop diário da mesa: R$ 2.500', 'Bateu → bloqueado até amanhã'],
                ['🚫','red', 'Exame: max R$ 4.999/dia',       'Excedente descontado (regra dos 50%)'],
                ['🚫','red', 'Simulador: max R$ 2.500/dia',   'Teto acumulado R$ 10.000'],
                ['🚫','red', 'Scalp mínimo: 50 pts WIN',      'Variação abaixo → operação não conta'],
                ['⏰','yellow', 'Encerrar 1h antes do fim',   'Sem posição aberta no fechamento'],
                ['⚠️','yellow', 'Regra dos 90%',             'Perda ≥ R$2.250 → operar todo dia ou cancela'],
                ['📅','yellow', 'Mensalidade: R$ 597',        'Tolerância de 3 dias. Atrasou = conta cancelada'],
                ['📋','yellow', 'Mín. 10 pregões/ciclo',      'Obrigatório para repasse'],
              ].map(([icon, type, title, sub]) => (
                <div key={title} style={{
                  display: 'flex', gap: 10, padding: '10px 12px', borderRadius: 8,
                  background: 'var(--bg3)', borderLeft: `3px solid ${type === 'red' ? 'var(--red)' : 'var(--yellow)'}`,
                }}>
                  <span>{icon}</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--txt)', marginBottom: 2 }}>{title}</div>
                    <div style={{ fontSize: 11, color: 'var(--txt3)' }}>{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={card({ marginBottom: 14 })}>
            <div style={SH}><span style={stitle}>Regras pessoais</span></div>
            <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
              {[
                ['✅','green', 'Risco/trade: R$ 250 máx',         '250 ÷ (stop × 0.20) = contratos'],
                ['✅','green', 'RR mínimo: 1:2',                   'Alvo ≥ 2× o stop. Senão, não entra'],
                ['✅','green', 'Stop diário pessoal: R$ 500',      '2 perdas cheias → fecha a plataforma'],
                ['✅','green', '3 perdas seguidas → para',         'Mesmo sem atingir R$ 500'],
                ['✅','green', 'Meta do dia: R$ 750',              'Batida → só opera com lucro protegido'],
                ['✅','green', 'Teto do dia: R$ 1.500',            'Bateu → encerra o dia'],
                ['⚠️','yellow', 'Stop semanal: R$ 1.250',         'Metade dos contratos até semana +'],
                ['🚫','red', 'PROIBIDO',                           'Preço médio, aumentar mão após perda, fora do setup'],
              ].map(([icon, type, title, sub]) => (
                <div key={title} style={{
                  display: 'flex', gap: 10, padding: '10px 12px', borderRadius: 8,
                  background: 'var(--bg3)', borderLeft: `3px solid ${type === 'green' ? 'var(--green)' : type === 'red' ? 'var(--red)' : 'var(--yellow)'}`,
                }}>
                  <span>{icon}</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--txt)', marginBottom: 2 }}>{title}</div>
                    <div style={{ fontSize: 11, color: 'var(--txt3)' }}>{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={card()}>
            <div style={SH}><span style={stitle}>Por fase</span></div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                ['var(--yellow)', 'EXAME (dez)', 'Nunca ultrapasse R$ 4.500/dia. Meta R$10k em ≥ 3 semanas.'],
                ['var(--blue,#5090f0)', 'SIMULADOR (jan)', 'Distribuir R$10k em ≥ 10 pregões. Meu teto R$1.500/dia.'],
                ['var(--green)', 'TRANSIÇÃO (fev/mar)', 'Curva limpa. Meta R$2.500–5.000, 15–20 pregões. Sem dias fora da curva.'],
                ['var(--gold)', 'CONTA REAL (abr)', 'Primeiras 2 semanas com 50% do risco. Repasse às sextas até 12h.'],
              ].map(([c, t, d]) => (
                <div key={t} style={{ display: 'flex', gap: 10, fontSize: 13, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ color: c, fontWeight: 800, minWidth: 160 }}>{t}</span>
                  <span style={{ color: 'var(--txt2)' }}>{d}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
