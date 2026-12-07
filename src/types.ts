export type AppMode = 'wellness' | 'interview' | 'bluff';

export type SessionPhase = 'setup' | 'calibrating' | 'active' | 'report';

export type SensorMode = 'live' | 'demo';

export interface AudioMetrics {
  rmsDb: number;
  noiseFloorDb: number;
  pitchHz: number;
  pitchJitterPct: number;
  shimmerPct: number; // Cycle/frame amplitude instability
  hnrDb: number; // Harmonic-to-Noise Ratio (voice clarity vs pressed/breathy tension)
  microTremorIndex: number; // 0..100 energy in 8-14 Hz vocal tremor band
  syllableRatePerSec: number; // Speaking cadence
  pitchVarianceHz: number; // Monotony vs erratic pitch swings
  spectralCentroidHz: number;
  isSpeaking: boolean;
  responseLatencyMs: number | null;
  hesitationPauses: number;
  waveform: number[];
  spectrum: number[]; // 24 normalized FFT bands (0..1)
}

export interface RoiBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface VisionMetrics {
  rppgBpm: number;
  rppgConfidence: number; // 0..1
  rppgHrvMs: number;
  motionIndex: number; // 0..100
  blinkRatePerMin: number;
  facialTensionIndex: number; // 0..100
  lightingScore: number; // 0..100
  rppgWaveform: number[];
  roiBox: RoiBox | null;
}

export interface BleHrMetrics {
  supported: boolean;
  connected: boolean;
  deviceName: string | null;
  bpm: number;
  hrvRmssdMs: number;
  lastUpdatedAt: number | null;
}

export interface BaselineProfile {
  calibratedAt: number;
  sampleCount: number;
  meanBpm: number;
  stdBpm: number;
  meanHrvMs: number;
  stdHrvMs: number;
  meanPitchHz: number;
  stdPitchHz: number;
  meanJitterPct: number;
  stdJitterPct: number;
  meanShimmerPct: number;
  stdShimmerPct: number;
  meanHnrDb: number;
  stdHnrDb: number;
  meanMicroTremor: number;
  stdMicroTremor: number;
  meanSyllableRate: number;
  stdSyllableRate: number;
  meanMotion: number;
  stdMotion: number;
  meanBlinkRate: number;
  stdBlinkRate: number;
  meanFacialTension: number;
  stdFacialTension: number;
  noiseFloorDb: number;
}

export interface ToneVerdict {
  truthConsistencyPct: number; // 0..100 (higher = closer to calm/consistent baseline tone)
  deceptionRiskPct: number; // 0..100 (inverse vocal stress/deception-risk signal)
  classification: 'consistent' | 'uncertain' | 'high_risk';
  label: string;
  cues: string[];
}

export interface StressBreakdown {
  overallScore: number; // 0..100
  cardiovascularScore: number; // 0..100
  vocalScore: number; // 0..100
  cognitiveLoadScore: number; // 0..100
  motorTensionScore: number; // 0..100
  signalConfidence: number; // 0..100
  band: 'calm' | 'moderate' | 'elevated' | 'high';
  summaryLabel: string;
  toneVerdict: ToneVerdict;
}

export interface QuestionItem {
  id: string;
  text: string;
  hint: string;
  category: 'calibration' | 'neutral' | 'challenging' | 'custom';
}

export interface QuestionResult {
  id: string;
  question: string;
  category: QuestionItem['category'];
  startedAt: number;
  durationMs: number;
  responseLatencyMs: number | null;
  hesitationPauses: number;
  transcript: string;
  hedgingWords: string[];
  oathWords: string[];
  avgBpm: number;
  bpmDelta: number;
  hrvDeltaMs: number;
  avgPitchHz: number;
  pitchDeltaPct: number;
  avgJitterPct: number;
  avgShimmerPct: number;
  avgMicroTremor: number;
  avgMotion: number;
  avgFacialTension: number;
  peakStressScore: number;
  avgStressScore: number;
  breakdown: StressBreakdown;
}
