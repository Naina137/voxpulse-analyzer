import React from 'react';
import { Download, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { AppMode, BaselineProfile, QuestionResult } from '../types';

interface SessionReportProps {
  mode: AppMode;
  baseline: BaselineProfile;
  results: QuestionResult[];
  isDemo: boolean;
  onRestart: () => void;
}

export const SessionReport: React.FC<SessionReportProps> = ({
  mode,
  baseline,
  results,
  isDemo,
  onRestart,
}) => {
  const avgOverall = results.length
    ? Math.round(results.reduce((acc, r) => acc + r.avgStressScore, 0) / results.length)
    : 0;
  const maxPeak = results.length ? Math.max(...results.map((r) => r.peakStressScore)) : 0;
  const highestQuestion = results.reduce<QuestionResult | null>(
    (best, curr) => (!best || curr.peakStressScore > best.peakStressScore ? curr : best),
    null,
  );

  const exportJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      mode,
      sensorMode: isDemo ? 'simulated-demo' : 'live-sensors',
      baseline,
      summary: {
        questionsCount: results.length,
        averageStressIndex: avgOverall,
        peakStressIndex: maxPeak,
        highestStressQuestion: highestQuestion?.question ?? null,
      },
      results,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veripulse-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title" style={{ fontSize: '1.15rem' }}>
            Session Biofeedback & Vocal Tone Report
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Mode: <strong style={{ color: 'var(--text)' }}>{mode.toUpperCase()}</strong> • Baseline HR:{' '}
            <strong style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(baseline.meanBpm)} BPM</strong> • Baseline Pitch:{' '}
            <strong style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(baseline.meanPitchHz)} Hz</strong> • Baseline Tremor:{' '}
            <strong style={{ fontFamily: 'var(--font-mono)' }}>{Math.round(baseline.meanMicroTremor)}%</strong>
            {isDemo ? ' • (Simulated Demo Data)' : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={exportJson}>
            <Download size={16} /> Export JSON
          </button>
          <button className="btn btn-primary" onClick={onRestart}>
            <RotateCcw size={16} /> New Session
          </button>
        </div>
      </div>

      <div className="metric-grid" style={{ marginBottom: 16 }}>
        <div className="metric-card">
          <div className="metric-label">Average Stress Index</div>
          <div className="metric-value">{avgOverall}%</div>
          <div className="metric-delta">Across {results.length} question(s)</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Peak Tension Spike</div>
          <div
            className="metric-value"
            style={{ color: maxPeak >= 70 ? 'var(--rose)' : maxPeak >= 45 ? 'var(--amber)' : 'var(--emerald)' }}
          >
            {maxPeak}%
          </div>
          <div className="metric-delta">Highest momentary arousal</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Highest Trigger</div>
          <div className="metric-value" style={{ fontSize: '0.86rem', fontFamily: 'var(--font-sans)' }}>
            {highestQuestion
              ? highestQuestion.question.slice(0, 56) + (highestQuestion.question.length > 56 ? '…' : '')
              : '—'}
          </div>
          <div className="metric-delta">
            {highestQuestion ? `Peak ${highestQuestion.peakStressScore}%` : ''}
          </div>
        </div>
      </div>

      <div className="report-grid">
        {results.map((item, idx) => {
          const isHigh = item.breakdown.toneVerdict.classification === 'high_risk' || item.peakStressScore >= 68;
          return (
            <div key={item.id + idx} className="report-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--indigo)', fontWeight: 700, marginBottom: 4 }}>
                    QUESTION {idx + 1} • {(item.durationMs / 1000).toFixed(1)}s
                  </div>
                  <div style={{ fontSize: '0.96rem', fontWeight: 600, marginBottom: 8 }}>{item.question}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      background: isHigh ? 'rgba(244,63,94,0.16)' : 'rgba(16,185,129,0.14)',
                      color: isHigh ? '#fda4af' : '#6ee7b7',
                      border: `1px solid ${isHigh ? 'rgba(244,63,94,0.45)' : 'rgba(16,185,129,0.4)'}`,
                    }}
                  >
                    {isHigh ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
                    {item.breakdown.toneVerdict.label} ({item.breakdown.toneVerdict.truthConsistencyPct}% Steady)
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    Stress Avg {item.avgStressScore}% / Peak {item.peakStressScore}%
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                  gap: 8,
                  marginTop: 8,
                  paddingTop: 10,
                  borderTop: '1px solid var(--border)',
                  fontSize: '0.78rem',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>Pulse: </span>
                  {item.avgBpm} BPM ({item.bpmDelta >= 0 ? `+${item.bpmDelta}` : item.bpmDelta})
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>Pitch Δ: </span>
                  {item.pitchDeltaPct >= 0 ? `+${item.pitchDeltaPct}%` : `${item.pitchDeltaPct}%`}
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>Jitter/Shimmer: </span>
                  {item.avgJitterPct}% / {item.avgShimmerPct}%
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>Micro-Tremor: </span>
                  {item.avgMicroTremor}%
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>Delay: </span>
                  {item.responseLatencyMs !== null ? `${(item.responseLatencyMs / 1000).toFixed(2)}s` : '—'}
                </div>
                <div>
                  <span style={{ color: 'var(--text-dim)' }}>Pauses: </span>
                  {item.hesitationPauses}
                </div>
              </div>

              {item.breakdown.toneVerdict.cues.length > 0 && (
                <div className="tag-row" style={{ marginTop: 10 }}>
                  {item.breakdown.toneVerdict.cues.map((cue) => (
                    <span key={cue} className="cue-tag">
                      {cue}
                    </span>
                  ))}
                </div>
              )}

              {item.transcript && (
                <div style={{ marginTop: 10, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <strong style={{ color: 'var(--text)' }}>Transcript:</strong> “{item.transcript}”
                  {(item.hedgingWords.length > 0 || item.oathWords.length > 0) && (
                    <div className="tag-row">
                      {item.hedgingWords.map((w, wi) => (
                        <span key={w + wi} className="hedge-tag">
                          hedge: {w}
                        </span>
                      ))}
                      {item.oathWords.map((w, wi) => (
                        <span key={w + wi} className="oath-tag">
                          oath/emphasis: {w}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
