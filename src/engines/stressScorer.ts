import type {
  AppMode,
  AudioMetrics,
  BaselineProfile,
  BleHrMetrics,
  QuestionItem,
  StressBreakdown,
  ToneVerdict,
  VisionMetrics,
} from '../types';

export interface CalibrationSample {
  bpm: number;
  hrvMs: number;
  pitchHz: number;
  jitterPct: number;
  shimmerPct: number;
  hnrDb: number;
  microTremor: number;
  syllableRate: number;
  motion: number;
  blinkRate: number;
  facialTension: number;
  noiseFloorDb: number;
}

export function buildBaselineProfile(samples: CalibrationSample[]): BaselineProfile {
  const safe =
    samples.length > 0
      ? samples
      : [
          {
            bpm: 72,
            hrvMs: 42,
            pitchHz: 145,
            jitterPct: 1.4,
            shimmerPct: 3.8,
            hnrDb: 16,
            microTremor: 12,
            syllableRate: 3.2,
            motion: 8,
            blinkRate: 15,
            facialTension: 10,
            noiseFloorDb: -56,
          },
        ];

  const bpms = safe.map((s) => s.bpm).filter((v) => v > 40);
  const hrvs = safe.map((s) => s.hrvMs).filter((v) => v > 8);
  const pitches = safe.map((s) => s.pitchHz).filter((v) => v > 60);
  const jitters = safe.map((s) => s.jitterPct).filter((v) => v > 0);
  const shimmers = safe.map((s) => s.shimmerPct).filter((v) => v > 0);
  const hnrs = safe.map((s) => s.hnrDb).filter((v) => v > 2);
  const tremors = safe.map((s) => s.microTremor).filter((v) => v > 0);
  const cadences = safe.map((s) => s.syllableRate).filter((v) => v > 0.5);
  const motions = safe.map((s) => s.motion);
  const blinks = safe.map((s) => s.blinkRate);
  const tensions = safe.map((s) => s.facialTension);
  const noises = safe.map((s) => s.noiseFloorDb);

  const [meanBpm, stdBpm] = meanAndStd(bpms, 72, 4);
  const [meanHrvMs, stdHrvMs] = meanAndStd(hrvs, 42, 7);
  const [meanPitchHz, stdPitchHz] = meanAndStd(pitches, 145, 14);
  const [meanJitterPct, stdJitterPct] = meanAndStd(jitters, 1.5, 0.7);
  const [meanShimmerPct, stdShimmerPct] = meanAndStd(shimmers, 4.0, 1.8);
  const [meanHnrDb, stdHnrDb] = meanAndStd(hnrs, 16, 2.5);
  const [meanMicroTremor, stdMicroTremor] = meanAndStd(tremors, 12, 8);
  const [meanSyllableRate, stdSyllableRate] = meanAndStd(cadences, 3.2, 0.8);
  const [meanMotion, stdMotion] = meanAndStd(motions, 8, 5);
  const [meanBlinkRate, stdBlinkRate] = meanAndStd(blinks, 15, 4);
  const [meanFacialTension, stdFacialTension] = meanAndStd(tensions, 10, 6);
  const [noiseFloorDb] = meanAndStd(noises, -56, 4);

  return {
    calibratedAt: Date.now(),
    sampleCount: safe.length,
    meanBpm,
    stdBpm: Math.max(3.5, stdBpm),
    meanHrvMs,
    stdHrvMs: Math.max(5, stdHrvMs),
    meanPitchHz,
    stdPitchHz: Math.max(10, stdPitchHz),
    meanJitterPct,
    stdJitterPct: Math.max(0.6, stdJitterPct),
    meanShimmerPct,
    stdShimmerPct: Math.max(1.4, stdShimmerPct),
    meanHnrDb,
    stdHnrDb: Math.max(2.0, stdHnrDb),
    meanMicroTremor,
    stdMicroTremor: Math.max(6, stdMicroTremor),
    meanSyllableRate,
    stdSyllableRate: Math.max(0.65, stdSyllableRate),
    meanMotion,
    stdMotion: Math.max(4, stdMotion),
    meanBlinkRate,
    stdBlinkRate: Math.max(3, stdBlinkRate),
    meanFacialTension,
    stdFacialTension: Math.max(5, stdFacialTension),
    noiseFloorDb,
  };
}

/**
 * Computes transparent multi-signal Stress & Vocal Tone Credibility Breakdown
 * relative to the user's own calibrated baseline.
 */
export function computeStressBreakdown(params: {
  baseline: BaselineProfile;
  audio: AudioMetrics;
  vision: VisionMetrics;
  ble: BleHrMetrics;
  hedgingCount: number;
  oathCount?: number;
  mode: AppMode;
}): StressBreakdown {
  const { baseline, audio, vision, ble, hedgingCount, oathCount = 0, mode } = params;

  const activeBpm = ble.connected && ble.bpm > 40 ? ble.bpm : vision.rppgBpm;
  const activeHrv = ble.connected && ble.hrvRmssdMs > 0 ? ble.hrvRmssdMs : vision.rppgHrvMs;
  const cardioTrust = ble.connected ? 0.96 : Math.max(0.25, vision.rppgConfidence);

  const safeDiv = (num: number, den: number, fb = 0): number => {
    if (!Number.isFinite(num) || !Number.isFinite(den) || Math.abs(den) < 1e-6) return fb;
    return num / den;
  };

  // 1. Cardiovascular Arousal (BPM increase + HRV drop)
  const bpmZ = Math.max(0, safeDiv(activeBpm - baseline.meanBpm, baseline.stdBpm));
  const hrvDropZ = Math.max(0, safeDiv(baseline.meanHrvMs - activeHrv, baseline.stdHrvMs));
  const rawCardio = clamp(bpmZ * 26 + hrvDropZ * 22, 0, 100);
  const cardiovascularScore = Math.round(rawCardio * cardioTrust + 14 * (1 - cardioTrust));

  // 2. Advanced Vocal Stress (Pitch shift + Jitter + Shimmer + HNR drop + 8-14Hz Micro-Tremor + Spectral Tension)
  let vocalScore = 12;
  const cues: string[] = [];

  if (audio.isSpeaking && audio.pitchHz > 60) {
    const shimmer = audio.shimmerPct ?? baseline.meanShimmerPct ?? 3.8;
    const hnr = audio.hnrDb ?? baseline.meanHnrDb ?? 16;
    const tremor = audio.microTremorIndex ?? baseline.meanMicroTremor ?? 12;
    const sylRate = audio.syllableRatePerSec ?? 0;

    const pitchShiftPct =
      baseline.meanPitchHz > 0
        ? safeDiv(audio.pitchHz - baseline.meanPitchHz, baseline.meanPitchHz) * 100
        : 0;
    const pitchDeltaZ = Math.abs(safeDiv(audio.pitchHz - baseline.meanPitchHz, baseline.stdPitchHz));
    const jitterZ = Math.max(0, safeDiv(audio.pitchJitterPct - baseline.meanJitterPct, baseline.stdJitterPct));
    const shimmerZ = Math.max(0, safeDiv(shimmer - (baseline.meanShimmerPct ?? 4), baseline.stdShimmerPct ?? 1.8));
    const hnrDropZ = Math.max(0, safeDiv((baseline.meanHnrDb ?? 16) - hnr, baseline.stdHnrDb ?? 2.5));
    const tremorZ = Math.max(0, safeDiv(tremor - (baseline.meanMicroTremor ?? 12), baseline.stdMicroTremor ?? 8));
    const brightTension = audio.spectralCentroidHz > 1800 ? (audio.spectralCentroidHz - 1800) / 50 : 0;

    vocalScore = Math.round(
      clamp(
        pitchDeltaZ * 17 +
          jitterZ * 16 +
          shimmerZ * 14 +
          hnrDropZ * 14 +
          tremorZ * 15 +
          brightTension,
        5,
        100,
      ),
    );

    if (Math.abs(pitchShiftPct) >= 10) {
      cues.push(
        `${pitchShiftPct > 0 ? '+' : ''}${Math.round(pitchShiftPct)}% Pitch Shift vs Baseline`,
      );
    }
    if (jitterZ >= 1.2 || shimmerZ >= 1.2) {
      cues.push('Vocal Jitter / Shimmer Instability');
    }
    if (tremorZ >= 1.2) {
      cues.push(`8–14 Hz Micro-Tremor Spike (${Math.round(tremor)}%)`);
    }
    if (hnrDropZ >= 1.2) {
      cues.push(`Pressed / Tense Voice (HNR ${hnr} dB)`);
    }
    if (sylRate > 0.4) {
      const baseRate = baseline.meanSyllableRate || 3.2;
      const rateDiffPct = safeDiv(sylRate - baseRate, baseRate) * 100;
      if (rateDiffPct <= -24) {
        cues.push(`Slowed Cadence (${Math.round(rateDiffPct)}% slower)`);
      } else if (rateDiffPct >= 28) {
        cues.push(`Rushed Cadence (+${Math.round(rateDiffPct)}% faster)`);
      }
    }
  }

  // 3. Cognitive Load & Hesitation (Response delay + pauses + hedging + unprompted oath phrases)
  const latencyPenalty =
    audio.responseLatencyMs !== null && audio.responseLatencyMs > 1150
      ? ((audio.responseLatencyMs - 1150) / 1000) * 19
      : 0;
  const pausePenalty = (audio.hesitationPauses ?? 0) * 13;
  const hedgePenalty = (hedgingCount ?? 0) * 10;
  const oathPenalty = (oathCount ?? 0) * 12;
  const cognitiveLoadScore = Math.round(
    clamp(10 + latencyPenalty + pausePenalty + hedgePenalty + oathPenalty, 0, 100),
  );

  if (audio.responseLatencyMs !== null && audio.responseLatencyMs > 1400) {
    cues.push(`Delayed Response (${(audio.responseLatencyMs / 1000).toFixed(2)}s)`);
  }
  if (audio.hesitationPauses >= 1) {
    cues.push(`${audio.hesitationPauses} Mid-Answer Hesitation Pause(s)`);
  }
  if (oathCount > 0) {
    cues.push(`Over-Emphasis / Oath Phrase(s)`);
  }
  if (hedgingCount > 0) {
    cues.push(`Uncertain / Hedging Language`);
  }

  // 4. Motor & Facial Tension
  const motionZ = Math.max(0, (vision.motionIndex - baseline.meanMotion) / baseline.stdMotion);
  const tensionZ = Math.max(0, (vision.facialTensionIndex - baseline.meanFacialTension) / baseline.stdFacialTension);
  const blinkZ = Math.max(0, (vision.blinkRatePerMin - baseline.meanBlinkRate) / baseline.stdBlinkRate);
  const motorTensionScore = Math.round(clamp(motionZ * 20 + tensionZ * 22 + blinkZ * 15, 0, 100));

  if (bpmZ >= 1.4) {
    cues.push(`Pulse +${Math.round(activeBpm - baseline.meanBpm)} BPM Above Baseline`);
  }

  // Weighted fusion
  const cardioW = ble.connected ? 0.30 : 0.18 * cardioTrust + 0.06;
  const vocalW = audio.isSpeaking ? 0.38 : 0.18;
  const cogW = 0.25;
  const motorW = 0.19;
  const weightSum = cardioW + vocalW + cogW + motorW;

  const overallScore = Math.round(
    clamp(
      (cardiovascularScore * cardioW +
        vocalScore * vocalW +
        cognitiveLoadScore * cogW +
        motorTensionScore * motorW) /
        weightSum,
      0,
      100,
    ),
  );

  // Tone Credibility Verdict (primarily Vocal + Cognitive Load + Cardio arousal)
  const deceptionRiskPct = Math.round(
    clamp(vocalScore * 0.48 + cognitiveLoadScore * 0.34 + cardiovascularScore * 0.18, 0, 100),
  );
  const truthConsistencyPct = 100 - deceptionRiskPct;

  let classification: ToneVerdict['classification'] = 'consistent';
  let toneLabel = 'Steady / Truth-Consistent Tone';
  if (deceptionRiskPct >= 62) {
    classification = 'high_risk';
    toneLabel = 'High Vocal Stress / Possible Bluff Risk';
  } else if (deceptionRiskPct >= 38) {
    classification = 'uncertain';
    toneLabel = 'Guarded / Uncertain Vocal Tone';
  }

  if (cues.length === 0) {
    cues.push('Pitch, shimmer, cadence & latency match calm baseline');
  }

  const lightFactor = vision.lightingScore / 100;
  const micFactor = audio.rmsDb > -65 ? 0.94 : 0.45;
  const signalConfidence = Math.round(
    clamp((cardioTrust * 0.35 + lightFactor * 0.20 + micFactor * 0.45) * 100, 25, 98),
  );

  let band: StressBreakdown['band'] = 'calm';
  if (overallScore >= 72) band = 'high';
  else if (overallScore >= 48) band = 'elevated';
  else if (overallScore >= 26) band = 'moderate';

  const summaryLabel = formatSummaryLabel(band, mode);

  return {
    overallScore,
    cardiovascularScore,
    vocalScore,
    cognitiveLoadScore,
    motorTensionScore,
    signalConfidence,
    band,
    summaryLabel,
    toneVerdict: {
      truthConsistencyPct,
      deceptionRiskPct,
      classification,
      label: toneLabel,
      cues: cues.slice(0, 4),
    },
  };
}

function formatSummaryLabel(band: StressBreakdown['band'], mode: AppMode): string {
  if (mode === 'bluff') {
    if (band === 'high') return 'High Arousal / Bluff-Risk Spike';
    if (band === 'elevated') return 'Noticeable Tension / Hesitation';
    if (band === 'moderate') return 'Mild Cognitive Load';
    return 'Steady Baseline (Calm Tone)';
  }
  if (mode === 'interview') {
    if (band === 'high') return 'High Nervousness / Rush';
    if (band === 'elevated') return 'Moderate Pressure Detected';
    if (band === 'moderate') return 'Focused Engagement';
    return 'Calm & Composed Delivery';
  }
  if (band === 'high') return 'High Acute Stress / Tension';
  if (band === 'elevated') return 'Elevated Tension';
  if (band === 'moderate') return 'Mild Arousal';
  return 'Relaxed / Baseline State';
}

function meanAndStd(values: number[], fallbackMean: number, fallbackStd: number): [number, number] {
  if (values.length === 0) return [fallbackMean, fallbackStd];
  const m = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - m) ** 2, 0) / values.length;
  return [Number(m.toFixed(2)), Number(Math.sqrt(variance).toFixed(2))];
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

export const CALIBRATION_PROMPTS: QuestionItem[] = [
  {
    id: 'cal-1',
    text: 'Apna poora naam aur aaj ki date boliye (State your full name and today’s date).',
    hint: 'Neutral baseline — speak normally for ~6 seconds',
    category: 'calibration',
  },
  {
    id: 'cal-2',
    text: 'Aap abhi kis shehar mein hain aur subah kya khaya? (Which city are you in & what did you eat?)',
    hint: 'Neutral memory — keeps your vocal tone & cadence natural',
    category: 'calibration',
  },
];

export const QUESTION_PACKS: Record<AppMode, QuestionItem[]> = {
  wellness: [
    {
      id: 'well-1',
      text: 'Aaj ka sabse bada kaam ya tension kya hai jo aapke dimaag mein chal raha hai?',
      hint: 'Observes stress & vocal tension when describing real worries',
      category: 'challenging',
    },
    {
      id: 'well-2',
      text: 'Kya aapne pichle 24 ghante mein proper neend aur rest liya hai?',
      hint: 'Checks fatigue & hesitation patterns',
      category: 'neutral',
    },
    {
      id: 'well-3',
      text: 'Jab koi unexpected deadline aati hai toh aapka body aur mind kaise react karta hai?',
      hint: 'Tracks acute cognitive load & pulse shift',
      category: 'challenging',
    },
    {
      id: 'well-4',
      text: 'Ek aisi baat batayein jisse aap abhi relaxed ya grateful feel karte hain.',
      hint: 'Tests stress recovery & heart-rate drop',
      category: 'neutral',
    },
  ],
  interview: [
    {
      id: 'int-1',
      text: 'Tell me about a project or situation where you made a major mistake — how did you handle it?',
      hint: 'Classic pressure question: watches response delay & voice jitter',
      category: 'challenging',
    },
    {
      id: 'int-2',
      text: 'Why should we choose you over other candidates with the same skills?',
      hint: 'Tracks vocal pitch stability & confidence',
      category: 'challenging',
    },
    {
      id: 'int-3',
      text: 'Walk me through your strongest technical or personal achievement.',
      hint: 'Baseline confidence comparison',
      category: 'neutral',
    },
    {
      id: 'int-4',
      text: 'What is your biggest weakness that you are genuinely trying to fix right now?',
      hint: 'Checks hedging words & micro-tension',
      category: 'challenging',
    },
  ],
  bluff: [
    {
      id: 'blf-1',
      text: 'Kya aapne kabhi kisi close friend ya family member se koi badi baat chhupayi hai?',
      hint: 'Bluff Challenge: watches sudden pitch shift, shimmer & micro-tremor',
      category: 'challenging',
    },
    {
      id: 'blf-2',
      text: 'Kya aap abhi apna phone bina kisi hesitation ke 5 minute ke liye kisi ko check karne de sakte hain?',
      hint: 'High cognitive-load prompt — observes instant vocal & facial reaction',
      category: 'challenging',
    },
    {
      id: 'blf-3',
      text: 'Batao: Kya aapne pichle hafte koi bahana banakar koi kaam ya call avoid kiya?',
      hint: 'Checks hesitation pauses & pitch jump vs baseline',
      category: 'challenging',
    },
    {
      id: 'blf-4',
      text: 'Seedha "Haan" ya "Nahi" mein boliye: Kya aap abhi bilkul 100% sach bol rahe hain?',
      hint: 'Direct closing check against personal vocal baseline',
      category: 'challenging',
    },
  ],
};
