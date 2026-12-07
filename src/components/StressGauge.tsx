import React from 'react';
import type { StressBreakdown, ToneVerdict } from '../types';

interface StressGaugeProps {
  breakdown: StressBreakdown;
}

function bandColor(band: StressBreakdown['band']): string {
  switch (band) {
    case 'high':
      return '#f43f5e';
    case 'elevated':
      return '#f59e0b';
    case 'moderate':
      return '#22d3ee';
    default:
      return '#10b981';
  }
}

function toneColor(classification: ToneVerdict['classification']): string {
  if (classification === 'high_risk') return '#f43f5e';
  if (classification === 'uncertain') return '#f59e0b';
  return '#10b981';
}

export const StressGauge: React.FC<StressGaugeProps> = ({ breakdown }) => {
  const color = bandColor(breakdown.band);
  const tColor = toneColor(breakdown.toneVerdict.classification);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 0.75;
  const arcLength = circumference * arcFraction;
  const filledLength = (breakdown.overallScore / 100) * arcLength;

  const bars = [
    {
      label: 'Cardiovascular Arousal (HR / HRV)',
      value: breakdown.cardiovascularScore,
      gradient: 'linear-gradient(90deg, #fb7185, #f43f5e)',
    },
    {
      label: 'Vocal Tone Stress (Pitch, Jitter, Shimmer & Tremor)',
      value: breakdown.vocalScore,
      gradient: 'linear-gradient(90deg, #22d3ee, #f59e0b)',
    },
    {
      label: 'Cognitive Load (Delay, Pauses & Verbal Markers)',
      value: breakdown.cognitiveLoadScore,
      gradient: 'linear-gradient(90deg, #818cf8, #c084fc)',
    },
    {
      label: 'Motor & Facial Micro-Tension',
      value: breakdown.motorTensionScore,
      gradient: 'linear-gradient(90deg, #34d399, #10b981)',
    },
  ];

  const bandPills = [
    { id: 'calm', label: '0–25% Calm', color: '#10b981' },
    { id: 'moderate', label: '26–47% Mild', color: '#22d3ee' },
    { id: 'elevated', label: '48–71% Elevated', color: '#f59e0b' },
    { id: 'high', label: '72–100% High', color: '#f43f5e' },
  ] as const;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', width: 144, height: 144, flexShrink: 0 }}>
          <svg width="144" height="144" viewBox="0 0 144 144">
            <circle
              cx="72"
              cy="72"
              r={radius}
              fill="none"
              stroke="rgba(148, 163, 184, 0.14)"
              strokeWidth="12"
              strokeDasharray={`${arcLength} ${circumference}`}
              strokeLinecap="round"
              transform="rotate(135 72 72)"
            />
            <circle
              cx="72"
              cy="72"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="12"
              strokeDasharray={`${filledLength} ${circumference}`}
              strokeLinecap="round"
              transform="rotate(135 72 72)"
              style={{ transition: 'stroke-dasharray 0.25s ease, stroke 0.25s ease' }}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '1.85rem',
                fontWeight: 700,
                color,
                lineHeight: 1,
              }}
            >
              {breakdown.overallScore}%
            </span>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 4 }}>
              STRESS INDEX
            </span>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 180 }}>
          <div
            style={{
              display: 'inline-block',
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: '0.75rem',
              fontWeight: 700,
              background: `${color}22`,
              color,
              border: `1px solid ${color}55`,
              marginBottom: 8,
            }}
          >
            {breakdown.summaryLabel}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45, marginBottom: 8 }}>
            Measured against your own calibrated baseline. Signal quality:{' '}
            <strong style={{ color: 'var(--text)', fontFamily: 'var(--font-mono)' }}>
              {breakdown.signalConfidence}%
            </strong>
          </div>

          <div className="band-legend-row">
            {bandPills.map((b) => {
              const active = breakdown.band === b.id;
              return (
                <span
                  key={b.id}
                  className="band-pill"
                  style={{
                    borderColor: active ? b.color : 'rgba(148,163,184,0.2)',
                    background: active ? `${b.color}24` : 'rgba(15,22,36,0.6)',
                    color: active ? b.color : 'var(--text-dim)',
                    fontWeight: active ? 700 : 500,
                  }}
                >
                  {b.label}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Vocal Tone Credibility Verdict Card */}
      <div
        className="tone-verdict-card"
        style={{
          borderColor: `${tColor}55`,
          background: `linear-gradient(135deg, ${tColor}16, rgba(15, 22, 36, 0.92))`,
        }}
      >
        <div className="tone-verdict-header">
          <span style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
            VOCAL TONE CREDIBILITY INDICATOR
          </span>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.76rem',
              fontWeight: 700,
              color: tColor,
            }}
          >
            Truth-Consistent {breakdown.toneVerdict.truthConsistencyPct}% • Bluff Risk {breakdown.toneVerdict.deceptionRiskPct}%
          </span>
        </div>

        <div style={{ fontSize: '0.98rem', fontWeight: 700, color: tColor, marginBottom: 8 }}>
          {breakdown.toneVerdict.label}
        </div>

        <div className="bar-track" style={{ height: 9, marginBottom: 10 }}>
          <div
            className="bar-fill"
            style={{
              width: `${breakdown.toneVerdict.truthConsistencyPct}%`,
              background: `linear-gradient(90deg, ${tColor}, #22d3ee)`,
            }}
          />
        </div>

        <div className="tag-row" style={{ marginTop: 0 }}>
          {breakdown.toneVerdict.cues.map((cue) => (
            <span key={cue} className="cue-tag">
              {cue}
            </span>
          ))}
        </div>
      </div>

      <div className="subscore-list">
        {bars.map((item) => (
          <div key={item.label} className="subscore-item">
            <div className="subscore-top">
              <span style={{ color: 'var(--text-muted)' }}>{item.label}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{item.value}%</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${item.value}%`, background: item.gradient }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
