import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Camera,
  CheckCircle2,
  HeartPulse,
  Info,
  Mic,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Square,
  StepForward,
  Volume2,
} from 'lucide-react';
import { AudioStressAnalyzer } from './engines/audioAnalyzer';
import { BleHeartRateClient } from './engines/bleHeartRate';
import { SpeechTranscriptTracker } from './engines/speechConsistency';
import {
  buildBaselineProfile,
  CALIBRATION_PROMPTS,
  type CalibrationSample,
  computeStressBreakdown,
  QUESTION_PACKS,
} from './engines/stressScorer';
import { VisionStressAnalyzer } from './engines/visionAnalyzer';
import { SparklineCanvas, SpectrumBarCanvas } from './components/SignalCharts';
import { StressGauge } from './components/StressGauge';
import { SessionReport } from './components/SessionReport';
import type {
  AppMode,
  AudioMetrics,
  BaselineProfile,
  BleHrMetrics,
  QuestionItem,
  QuestionResult,
  SensorMode,
  SessionPhase,
  StressBreakdown,
  VisionMetrics,
} from './types';

const INITIAL_AUDIO: AudioMetrics = {
  rmsDb: -70,
  noiseFloorDb: -58,
  pitchHz: 0,
  pitchJitterPct: 0,
  shimmerPct: 0,
  hnrDb: 16,
  microTremorIndex: 0,
  syllableRatePerSec: 0,
  pitchVarianceHz: 0,
  spectralCentroidHz: 0,
  isSpeaking: false,
  responseLatencyMs: null,
  hesitationPauses: 0,
  waveform: new Array(48).fill(0),
  spectrum: new Array(24).fill(0),
};

const INITIAL_VISION: VisionMetrics = {
  rppgBpm: 72,
  rppgConfidence: 0,
  rppgHrvMs: 40,
  motionIndex: 0,
  blinkRatePerMin: 14,
  facialTensionIndex: 0,
  lightingScore: 0,
  rppgWaveform: [],
  roiBox: null,
};

const CALIBRATION_DURATION_MS = 14_000;

export function App() {
  const [mode, setMode] = useState<AppMode>('bluff');
  const [phase, setPhase] = useState<SessionPhase>('setup');
  const [sensorMode, setSensorMode] = useState<SensorMode>('live');
  const [sensorsReady, setSensorsReady] = useState(false);
  const [sensorError, setSensorError] = useState<string | null>(null);

  const [audio, setAudio] = useState<AudioMetrics>(INITIAL_AUDIO);
  const [vision, setVision] = useState<VisionMetrics>(INITIAL_VISION);
  const [ble, setBle] = useState<BleHrMetrics>({
    supported: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
    connected: false,
    deviceName: null,
    bpm: 0,
    hrvRmssdMs: 0,
    lastUpdatedAt: null,
  });
  const [bleError, setBleError] = useState<string | null>(null);

  const [transcript, setTranscript] = useState('');
  const [hedgingWords, setHedgingWords] = useState<string[]>([]);
  const [oathWords, setOathWords] = useState<string[]>([]);
  const [speechSupported, setSpeechSupported] = useState(false);

  const [calibrationMsLeft, setCalibrationMsLeft] = useState(CALIBRATION_DURATION_MS);
  const [baseline, setBaseline] = useState<BaselineProfile | null>(null);

  const [questions, setQuestions] = useState<QuestionItem[]>(QUESTION_PACKS.bluff);
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [customQuestionInput, setCustomQuestionInput] = useState('');
  const [results, setResults] = useState<QuestionResult[]>([]);
  const [videoAspect, setVideoAspect] = useState<string>('4 / 3');

  const [demoArousalLevel, setDemoArousalLevel] = useState<number>(22);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioEngineRef = useRef<AudioStressAnalyzer | null>(null);
  const visionEngineRef = useRef<VisionStressAnalyzer | null>(null);
  const bleClientRef = useRef<BleHeartRateClient | null>(null);
  const speechRef = useRef<SpeechTranscriptTracker | null>(null);
  const rafRef = useRef<number | null>(null);

  const calibrationSamplesRef = useRef<CalibrationSample[]>([]);
  const calibrationStartRef = useRef<number>(0);

  const questionStartRef = useRef<number>(0);
  const questionStatsRef = useRef<{
    stressScores: number[];
    bpms: number[];
    hrvs: number[];
    pitches: number[];
    jitters: number[];
    shimmers: number[];
    tremors: number[];
    motions: number[];
    tensions: number[];
    lastBreakdown: StressBreakdown | null;
  }>({
    stressScores: [],
    bpms: [],
    hrvs: [],
    pitches: [],
    jitters: [],
    shimmers: [],
    tremors: [],
    motions: [],
    tensions: [],
    lastBreakdown: null,
  });

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const sensorModeRef = useRef(sensorMode);
  sensorModeRef.current = sensorMode;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;
  const bleRef = useRef(ble);
  bleRef.current = ble;
  const hedgingRef = useRef(hedgingWords);
  hedgingRef.current = hedgingWords;
  const oathRef = useRef(oathWords);
  oathRef.current = oathWords;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const demoArousalRef = useRef(demoArousalLevel);
  demoArousalRef.current = demoArousalLevel;

  useEffect(() => {
    bleClientRef.current = new BleHeartRateClient((next) => setBle(next));
    const tracker = new SpeechTranscriptTracker((upd) => {
      setTranscript(upd.transcript);
      setHedgingWords(upd.hedgingWords);
      setOathWords(upd.oathWords);
    });
    speechRef.current = tracker;
    setSpeechSupported(tracker.supported);

    return () => {
      stopAllSensors();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === 'setup') {
      setQuestions(QUESTION_PACKS[mode]);
    }
  }, [mode, phase]);

  const stopAllSensors = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    audioEngineRef.current?.stop();
    speechRef.current?.stop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setSensorsReady(false);
  }, []);

  const liveBreakdown: StressBreakdown = useMemo(() => {
    const activeBaseline =
      baseline ??
      buildBaselineProfile([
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
          blinkRate: 14,
          facialTension: 10,
          noiseFloorDb: -56,
        },
      ]);

    return computeStressBreakdown({
      baseline: activeBaseline,
      audio,
      vision,
      ble,
      hedgingCount: hedgingWords.length,
      oathCount: oathWords.length,
      mode,
    });
  }, [baseline, audio, vision, ble, hedgingWords.length, oathWords.length, mode]);

  const startLiveLoop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    let lastUiUpdate = 0;
    const tick = () => {
      const now = performance.now();

      if (now - lastUiUpdate >= 90) {
        lastUiUpdate = now;

        let nextAudio: AudioMetrics;
        let nextVision: VisionMetrics;

        if (sensorModeRef.current === 'demo') {
          const arousal = demoArousalRef.current;
          const t = now / 1000;
          const bpm = Math.round(70 + arousal * 0.42 + Math.sin(t * 1.1) * 2.2);
          const hrv = Math.max(14, Math.round(52 - arousal * 0.34 + Math.cos(t * 0.7) * 2));
          const pitchHz = Math.round(140 + arousal * 0.55 + Math.sin(t * 4) * 5);
          const jitterPct = Number((0.9 + (arousal / 100) * 4.5).toFixed(2));
          const shimmerPct = Number((2.8 + (arousal / 100) * 9.4).toFixed(2));
          const hnrDb = Number(Math.max(6, 18 - (arousal / 100) * 8.5).toFixed(1));
          const microTremorIndex = Math.round(10 + (arousal / 100) * 62 + Math.sin(t * 3) * 4);
          const syllableRatePerSec = arousal > 65 ? 2.1 : 3.3;
          const motion = Math.round(6 + (arousal / 100) * 28 + Math.abs(Math.sin(t * 2)) * 4);
          const tension = Math.round(8 + (arousal / 100) * 38);
          const wf = Array.from({ length: 48 }, (_, i) => Math.sin(t * 9 + i * 0.35) * (0.12 + arousal / 220));
          const spectrum = Array.from({ length: 24 }, (_, i) => {
            const bell = Math.exp(-((i - (4 + (arousal / 100) * 10)) ** 2) / 36);
            return Number(Math.min(1, Math.max(0.06, bell * (0.32 + (arousal / 100) * 0.65) + Math.abs(Math.sin(t * 6 + i)) * 0.12)).toFixed(2));
          });
          const rppgWf = Array.from({ length: 64 }, (_, i) => Math.sin((bpm / 60) * 2 * Math.PI * (t + i / 30)));

          nextAudio = {
            rmsDb: -24,
            noiseFloorDb: -58,
            pitchHz,
            pitchJitterPct: jitterPct,
            shimmerPct,
            hnrDb,
            microTremorIndex,
            syllableRatePerSec,
            pitchVarianceHz: Math.round(6 + (arousal / 100) * 18),
            spectralCentroidHz: Math.round(1150 + arousal * 14),
            isSpeaking: true,
            responseLatencyMs: arousal > 55 ? 2150 : 680,
            hesitationPauses: arousal > 60 ? 2 : 0,
            waveform: wf,
            spectrum,
          };

          nextVision = {
            rppgBpm: bpm,
            rppgConfidence: 0.84,
            rppgHrvMs: hrv,
            motionIndex: motion,
            blinkRatePerMin: Math.round(14 + arousal * 0.18),
            facialTensionIndex: tension,
            lightingScore: 88,
            rppgWaveform: rppgWf,
            roiBox: { x: 0.35, y: 0.18, w: 0.3, h: 0.48 },
          };
        } else {
          nextAudio = audioEngineRef.current?.sample() ?? INITIAL_AUDIO;
          nextVision =
            videoRef.current && visionEngineRef.current
              ? visionEngineRef.current.processFrame(videoRef.current)
              : INITIAL_VISION;
        }

        setAudio(nextAudio);
        setVision(nextVision);

        const activeBpm = bleRef.current.connected && bleRef.current.bpm > 40 ? bleRef.current.bpm : nextVision.rppgBpm;
        const activeHrv =
          bleRef.current.connected && bleRef.current.hrvRmssdMs > 0
            ? bleRef.current.hrvRmssdMs
            : nextVision.rppgHrvMs;

        if (phaseRef.current === 'calibrating') {
          calibrationSamplesRef.current.push({
            bpm: activeBpm,
            hrvMs: activeHrv,
            pitchHz: nextAudio.pitchHz,
            jitterPct: nextAudio.pitchJitterPct,
            shimmerPct: nextAudio.shimmerPct,
            hnrDb: nextAudio.hnrDb,
            microTremor: nextAudio.microTremorIndex,
            syllableRate: nextAudio.syllableRatePerSec,
            motion: nextVision.motionIndex,
            blinkRate: nextVision.blinkRatePerMin,
            facialTension: nextVision.facialTensionIndex,
            noiseFloorDb: nextAudio.noiseFloorDb,
          });

          const elapsed = now - calibrationStartRef.current;
          const left = Math.max(0, CALIBRATION_DURATION_MS - elapsed);
          setCalibrationMsLeft(left);

          if (left <= 0) {
            const prof = buildBaselineProfile(calibrationSamplesRef.current);
            setBaseline(prof);
            baselineRef.current = prof;
            setPhase('active');
            setCurrentQIdx(0);
            questionStartRef.current = performance.now();
            questionStatsRef.current = {
              stressScores: [],
              bpms: [],
              hrvs: [],
              pitches: [],
              jitters: [],
              shimmers: [],
              tremors: [],
              motions: [],
              tensions: [],
              lastBreakdown: null,
            };
            audioEngineRef.current?.markQuestionStart();
            speechRef.current?.resetTranscript();
          }
        }

        if (phaseRef.current === 'active' && baselineRef.current) {
          const bd = computeStressBreakdown({
            baseline: baselineRef.current,
            audio: nextAudio,
            vision: nextVision,
            ble: bleRef.current,
            hedgingCount: hedgingRef.current.length,
            oathCount: oathRef.current.length,
            mode: modeRef.current,
          });
          const qs = questionStatsRef.current;
          qs.stressScores.push(bd.overallScore);
          if (activeBpm > 40) qs.bpms.push(activeBpm);
          if (activeHrv > 0) qs.hrvs.push(activeHrv);
          if (nextAudio.isSpeaking && nextAudio.pitchHz > 60) {
            qs.pitches.push(nextAudio.pitchHz);
            qs.jitters.push(nextAudio.pitchJitterPct);
            qs.shimmers.push(nextAudio.shimmerPct);
            qs.tremors.push(nextAudio.microTremorIndex);
          }
          qs.motions.push(nextVision.motionIndex);
          qs.tensions.push(nextVision.facialTensionIndex);
          qs.lastBreakdown = bd;
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const handleEnableSensors = async (chosenMode: SensorMode) => {
    setSensorError(null);
    stopAllSensors();
    setSensorMode(chosenMode);
    sensorModeRef.current = chosenMode;

    if (chosenMode === 'demo') {
      setSensorsReady(true);
      startLiveLoop();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
          setVideoAspect(`${videoRef.current.videoWidth} / ${videoRef.current.videoHeight}`);
        }
      }

      const audioEngine = new AudioStressAnalyzer();
      audioEngine.start(stream);
      audioEngineRef.current = audioEngine;

      const visionEngine = new VisionStressAnalyzer();
      visionEngine.reset();
      visionEngineRef.current = visionEngine;

      speechRef.current?.start();
      setSensorsReady(true);
      startLiveLoop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera or microphone access denied.';
      setSensorError(
        `Could not start Camera/Mic (${msg}). Allow browser permissions or try Simulated Demo Mode.`,
      );
      setSensorsReady(false);
    }
  };

  const handleConnectBle = async () => {
    setBleError(null);
    try {
      await bleClientRef.current?.connect();
    } catch (err) {
      setBleError(err instanceof Error ? err.message : 'Bluetooth pairing cancelled or unavailable.');
    }
  };

  const startCalibration = () => {
    calibrationSamplesRef.current = [];
    calibrationStartRef.current = performance.now();
    setCalibrationMsLeft(CALIBRATION_DURATION_MS);
    setResults([]);
    setBaseline(null);
    setPhase('calibrating');
  };

  const recordCurrentQuestionResult = () => {
    const q = questions[currentQIdx];
    const b = baselineRef.current;
    if (!q || !b) return;

    const qs = questionStatsRef.current;
    const avg = (arr: number[], fb: number) =>
      arr.length ? arr.reduce((a, c) => a + c, 0) / arr.length : fb;

    const avgBpm = Math.round(avg(qs.bpms, b.meanBpm));
    const avgHrv = Math.round(avg(qs.hrvs, b.meanHrvMs));
    const avgPitch = Math.round(avg(qs.pitches, b.meanPitchHz));
    const avgJitter = Number(avg(qs.jitters, b.meanJitterPct).toFixed(2));
    const avgShimmer = Number(avg(qs.shimmers, b.meanShimmerPct).toFixed(2));
    const avgMicroTremor = Math.round(avg(qs.tremors, b.meanMicroTremor));
    const avgMotion = Math.round(avg(qs.motions, b.meanMotion));
    const avgTension = Math.round(avg(qs.tensions, b.meanFacialTension));
    const avgStress = Math.round(avg(qs.stressScores, liveBreakdown.overallScore));
    const peakStress = qs.stressScores.length ? Math.max(...qs.stressScores) : liveBreakdown.overallScore;

    const entry: QuestionResult = {
      id: q.id,
      question: q.text,
      category: q.category,
      startedAt: questionStartRef.current,
      durationMs: Math.max(500, Math.round(performance.now() - questionStartRef.current)),
      responseLatencyMs: audio.responseLatencyMs,
      hesitationPauses: audio.hesitationPauses,
      transcript: transcript.trim(),
      hedgingWords: [...hedgingWords],
      oathWords: [...oathWords],
      avgBpm,
      bpmDelta: Math.round(avgBpm - b.meanBpm),
      hrvDeltaMs: Math.round(avgHrv - b.meanHrvMs),
      avgPitchHz: avgPitch,
      pitchDeltaPct: b.meanPitchHz > 0 ? Math.round(((avgPitch - b.meanPitchHz) / b.meanPitchHz) * 100) : 0,
      avgJitterPct: avgJitter,
      avgShimmerPct: avgShimmer,
      avgMicroTremor,
      avgMotion,
      avgFacialTension: avgTension,
      peakStressScore: peakStress,
      avgStressScore: avgStress,
      breakdown: qs.lastBreakdown ?? liveBreakdown,
    };

    setResults((prev) => [...prev, entry]);
  };

  const handleNextQuestion = () => {
    recordCurrentQuestionResult();
    const nextIdx = currentQIdx + 1;
    if (nextIdx >= questions.length) {
      setPhase('report');
      return;
    }
    setCurrentQIdx(nextIdx);
    questionStartRef.current = performance.now();
    questionStatsRef.current = {
      stressScores: [],
      bpms: [],
      hrvs: [],
      pitches: [],
      jitters: [],
      shimmers: [],
      tremors: [],
      motions: [],
      tensions: [],
      lastBreakdown: null,
    };
    audioEngineRef.current?.markQuestionStart();
    speechRef.current?.resetTranscript();
  };

  const handleFinishEarly = () => {
    recordCurrentQuestionResult();
    setPhase('report');
  };

  const handleAddCustomQuestion = () => {
    const trimmed = customQuestionInput.trim();
    if (!trimmed) return;
    const item: QuestionItem = {
      id: `custom-${Date.now()}`,
      text: trimmed,
      hint: 'Custom question added by interviewer / user',
      category: 'custom',
    };
    setQuestions((prev) => [...prev, item]);
    setCustomQuestionInput('');
  };

  const handleRestart = () => {
    setPhase('setup');
    setResults([]);
    setBaseline(null);
    setCurrentQIdx(0);
    speechRef.current?.resetTranscript();
  };

  const activeBpm = ble.connected && ble.bpm > 40 ? ble.bpm : vision.rppgBpm;
  const activeHrv = ble.connected && ble.hrvRmssdMs > 0 ? ble.hrvRmssdMs : vision.rppgHrvMs;
  const calProgressPct = Math.min(100, Math.round(((CALIBRATION_DURATION_MS - calibrationMsLeft) / CALIBRATION_DURATION_MS) * 100));
  const calPrompt = calibrationMsLeft > CALIBRATION_DURATION_MS / 2 ? CALIBRATION_PROMPTS[0] : CALIBRATION_PROMPTS[1];
  const currentQ = questions[currentQIdx];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Activity size={22} />
          </div>
          <div>
            <h1 className="brand-title">VoxPulse Vocal Tone & Biofeedback Analyzer</h1>
            <p className="brand-sub">
              Voice Pitch, Shimmer, 8–14 Hz Micro-Tremor, Cadence & HNR + Camera rPPG + BLE Heart Rate
            </p>
          </div>
        </div>

        <div className="topbar-actions">
          <span className={`pill ${sensorsReady ? (sensorMode === 'demo' ? 'demo' : 'live') : ''}`}>
            {sensorsReady
              ? sensorMode === 'demo'
                ? 'SIMULATED DEMO'
                : 'SENSORS LIVE'
              : 'SENSORS OFF'}
          </span>

          {ble.supported && (
            <button
              className="btn"
              onClick={ble.connected ? () => bleClientRef.current?.disconnect() : handleConnectBle}
              title="Pair a Bluetooth Heart Rate Strap or Smartwatch for clinical-grade BPM & HRV"
            >
              <Bluetooth size={15} color={ble.connected ? '#22d3ee' : undefined} />
              {ble.connected ? `${ble.deviceName ?? 'BLE HR'} (${ble.bpm} BPM)` : 'Pair BLE HR Band'}
            </button>
          )}

          {sensorsReady && (
            <button className="btn btn-danger" onClick={() => { stopAllSensors(); setPhase('setup'); }}>
              <Square size={14} /> Stop Sensors
            </button>
          )}
        </div>
      </header>

      <div className="notice-banner">
        <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 1, color: 'var(--cyan)' }} />
        <div>
          <strong>Honest Science Note:</strong> Voice tone analysis cannot prove 100% truth vs. lie on its own.
          VoxPulse analyzes <strong>7 real vocal biomarkers</strong> (pitch shift, jitter, shimmer, HNR clarity, 8–14 Hz micro-tremor, speaking cadence & hesitation delay) alongside pulse/facial tension against your own baseline as a{' '}
          <strong>probabilistic credibility & stress indicator</strong>.
        </div>
      </div>

      {bleError && (
        <div className="notice-banner" style={{ borderColor: 'rgba(245,158,11,0.45)', background: 'rgba(245,158,11,0.08)' }}>
          <Info size={16} />
          <span>{bleError}</span>
        </div>
      )}

      {phase === 'setup' && (
        <div className="mode-grid">
          <button className={`mode-card ${mode === 'bluff' ? 'active' : ''}`} onClick={() => setMode('bluff')}>
            <div className="mode-card-title">
              <Sparkles size={18} color="#f59e0b" /> Truth / Bluff Tone Analyzer
            </div>
            <div className="mode-card-desc">
              Judges vocal consistency vs. bluff-risk using pitch shift, shimmer, 8–14 Hz micro-tremor, pauses & oath phrases.
            </div>
          </button>

          <button className={`mode-card ${mode === 'interview' ? 'active' : ''}`} onClick={() => setMode('interview')}>
            <div className="mode-card-title">
              <Volume2 size={18} color="#22d3ee" /> Interview Confidence Coach
            </div>
            <div className="mode-card-desc">
              Practice tough interview questions while measuring response delay, vocal jitter, and composure under pressure.
            </div>
          </button>

          <button className={`mode-card ${mode === 'wellness' ? 'active' : ''}`} onClick={() => setMode('wellness')}>
            <div className="mode-card-title">
              <HeartPulse size={18} color="#10b981" /> Stress & Tension Check
            </div>
            <div className="mode-card-desc">
              Track acute stress, pulse elevation, and voice tension across daily wellness prompts (Hindi/English).
            </div>
          </button>
        </div>
      )}

      {phase === 'report' && baseline ? (
        <SessionReport
          mode={mode}
          baseline={baseline}
          results={results}
          isDemo={sensorMode === 'demo'}
          onRestart={handleRestart}
        />
      ) : (
        <div className="dashboard-grid">
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Camera size={17} color="var(--cyan)" /> Live Vocal & Optical Telemetry
              </h2>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                Light: {vision.lightingScore}% • HNR: {audio.hnrDb} dB
              </span>
            </div>

            <div className="video-stage" style={{ aspectRatio: sensorsReady && sensorMode === 'live' ? videoAspect : '4 / 3' }}>
              <video
                ref={videoRef}
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  if (v.videoWidth > 0 && v.videoHeight > 0) {
                    setVideoAspect(`${v.videoWidth} / ${v.videoHeight}`);
                  }
                }}
                style={{ display: sensorsReady && sensorMode === 'live' ? 'block' : 'none' }}
              />

              {sensorsReady && vision.roiBox && (
                <div
                  className="video-overlay-roi"
                  style={{
                    left: `${(1 - vision.roiBox.x - vision.roiBox.w) * 100}%`,
                    top: `${vision.roiBox.y * 100}%`,
                    width: `${vision.roiBox.w * 100}%`,
                    height: `${vision.roiBox.h * 100}%`,
                  }}
                >
                  <span className="roi-tag">
                    {sensorMode === 'demo' ? 'DEMO ROI TRACK' : `rPPG FOREHEAD ROI • ${activeBpm} BPM`}
                  </span>
                </div>
              )}

              {!sensorsReady && (
                <div className="video-placeholder">
                  <Camera size={38} color="var(--cyan)" />
                  <div style={{ fontWeight: 600, color: 'var(--text)' }}>
                    Start Microphone + Webcam for Real Tone & Pulse Analysis
                  </div>
                  <div style={{ fontSize: '0.8rem', maxWidth: 360 }}>
                    Speak clearly into your mic in a quiet room for accurate pitch, shimmer, HNR, and micro-tremor scoring.
                  </div>
                  {sensorError && (
                    <div style={{ color: '#fda4af', fontSize: '0.78rem', maxWidth: 380 }}>{sensorError}</div>
                  )}
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                    <button className="btn btn-primary" onClick={() => handleEnableSensors('live')}>
                      <Play size={15} /> Enable Camera & Mic
                    </button>
                    <button className="btn" onClick={() => handleEnableSensors('demo')}>
                      Try Simulated Demo
                    </button>
                  </div>
                </div>
              )}

              {sensorsReady && sensorMode === 'demo' && (
                <div className="video-placeholder" style={{ background: 'radial-gradient(circle, #0e1a2f, #050811)' }}>
                  <Activity size={36} color="var(--amber)" />
                  <div style={{ fontWeight: 700, color: 'var(--amber)' }}>Simulated Sensor Demo Active</div>
                  <div style={{ fontSize: '0.8rem', maxWidth: 340 }}>
                    Slide the arousal level up/down to preview how vocal pitch, shimmer, 8–14 Hz micro-tremor, and the Tone Credibility meter react.
                  </div>
                  <div style={{ width: '75%', marginTop: 8 }}>
                    <label style={{ fontSize: '0.76rem', display: 'block', marginBottom: 4 }}>
                      Simulated Arousal / Vocal Stress: {demoArousalLevel}%
                    </label>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={demoArousalLevel}
                      onChange={(e) => setDemoArousalLevel(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
              )}

              {sensorsReady && (
                <div className="video-hud-bottom">
                  <span className="hud-chip">
                    {ble.connected ? 'BLE HR' : 'rPPG'} {activeBpm} BPM
                  </span>
                  <span className="hud-chip">
                    {audio.isSpeaking ? `VOICE ${audio.pitchHz} Hz` : 'MIC QUIET'} ({audio.rmsDb} dB)
                  </span>
                </div>
              )}
            </div>

            <div className="metric-grid">
              <div className="metric-card accent-cyan">
                <div className="metric-label">
                  <span>Voice Pitch</span>
                  <span style={{ color: 'var(--cyan)' }}>Hz</span>
                </div>
                <div className="metric-value" style={{ color: 'var(--cyan)' }}>
                  {audio.pitchHz > 0 ? `${audio.pitchHz} Hz` : '—'}
                </div>
                <div className="metric-delta">
                  {baseline ? `Base: ${Math.round(baseline.meanPitchHz)} Hz` : `Var: ±${audio.pitchVarianceHz} Hz`}
                </div>
              </div>

              <div className="metric-card accent-amber">
                <div className="metric-label">
                  <span>Jitter / Shimmer</span>
                  <span style={{ color: 'var(--amber)' }}>%</span>
                </div>
                <div className="metric-value" style={{ color: '#fcd34d' }}>
                  {audio.pitchJitterPct}% / {audio.shimmerPct}%
                </div>
                <div className="metric-delta">Pitch & amplitude tremor</div>
              </div>

              <div className="metric-card accent-violet">
                <div className="metric-label">
                  <span>Micro-Tremor</span>
                  <span style={{ color: '#c4b5fd' }}>8–14Hz</span>
                </div>
                <div className="metric-value" style={{ color: '#c4b5fd' }}>{audio.microTremorIndex}%</div>
                <div className="metric-delta">HNR clarity: {audio.hnrDb} dB</div>
              </div>

              <div className="metric-card accent-indigo">
                <div className="metric-label">
                  <span>Cadence & Delay</span>
                  <span style={{ color: 'var(--indigo)' }}>syll/s</span>
                </div>
                <div className="metric-value" style={{ color: '#a5b4fc' }}>{audio.syllableRatePerSec} /s</div>
                <div className="metric-delta">
                  Delay:{' '}
                  {audio.responseLatencyMs !== null ? `${(audio.responseLatencyMs / 1000).toFixed(2)}s` : '—'} • Pauses:{' '}
                  {audio.hesitationPauses}
                </div>
              </div>

              <div className="metric-card accent-rose">
                <div className="metric-label">
                  <span>Heart Rate</span>
                  <span style={{ color: '#fda4af' }}>{ble.connected ? 'BLE' : 'rPPG'}</span>
                </div>
                <div className="metric-value" style={{ color: '#fda4af' }}>{activeBpm} BPM</div>
                <div className="metric-delta">HRV: {activeHrv} ms</div>
              </div>

              <div className="metric-card accent-emerald">
                <div className="metric-label">
                  <span>Facial Tension</span>
                  <span style={{ color: 'var(--emerald)' }}>Blink</span>
                </div>
                <div className="metric-value" style={{ color: '#6ee7b7' }}>{vision.facialTensionIndex}%</div>
                <div className="metric-delta">Blink: {vision.blinkRatePerMin}/min</div>
              </div>
            </div>

            <div className="charts-row">
              <div className="chart-box">
                <div className="chart-header">
                  <span>Optical Pulse Trace (rPPG)</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--emerald)' }}>
                    {activeBpm} BPM
                  </span>
                </div>
                <SparklineCanvas data={vision.rppgWaveform} color="#10b981" min={-2.5} max={2.5} fill />
              </div>

              <div className="chart-box">
                <div className="chart-header">
                  <span>Microphone Waveform</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--cyan)' }}>
                    {audio.rmsDb} dBFS
                  </span>
                </div>
                <SparklineCanvas data={audio.waveform} color="#22d3ee" min={-0.35} max={0.35} />
              </div>

              <div className="chart-box-full">
                <div className="chart-header">
                  <span>Live Vocal Frequency Spectrum (80 Hz – 4000 Hz)</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--amber)' }}>
                    Centroid: {audio.spectralCentroidHz > 0 ? `${audio.spectralCentroidHz} Hz` : '—'}
                  </span>
                </div>
                <SpectrumBarCanvas bins={audio.spectrum} height={58} />
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Mic size={17} color="var(--indigo)" />
                {phase === 'setup' && 'Step 1 — Session & Question Setup'}
                {phase === 'calibrating' && 'Step 2 — Personal Baseline Calibration'}
                {phase === 'active' && `Question ${currentQIdx + 1} of ${questions.length}`}
              </h2>
              {baseline && (
                <span className="pill live">
                  <CheckCircle2 size={13} /> Baseline Locked
                </span>
              )}
            </div>

            {phase === 'setup' && (
              <div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 0, lineHeight: 1.5 }}>
                  First, enable your camera & mic (or Demo Mode). Then run a quick{' '}
                  <strong style={{ color: 'var(--text)' }}>14-second Baseline Calibration</strong> so VoxPulse learns{' '}
                  <em>your</em> calm voice pitch, shimmer, micro-tremor, and cadence before judging tone shifts.
                </p>

                <div className="question-box" style={{ marginBottom: 12 }}>
                  <div className="question-meta">
                    <span>SELECTED QUESTION QUEUE ({questions.length})</span>
                    <span>{mode.toUpperCase()}</span>
                  </div>
                  <ol style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: '0.84rem', lineHeight: 1.6, color: '#e2e8f0' }}>
                    {questions.map((q) => (
                      <li key={q.id}>{q.text}</li>
                    ))}
                  </ol>

                  <div className="custom-input-row">
                    <input
                      className="text-input"
                      placeholder="Add your own Hindi or English question..."
                      value={customQuestionInput}
                      onChange={(e) => setCustomQuestionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddCustomQuestion();
                      }}
                    />
                    <button className="btn" onClick={handleAddCustomQuestion}>
                      <Plus size={15} /> Add
                    </button>
                  </div>
                </div>

                <button
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px 16px', fontSize: '0.95rem' }}
                  disabled={!sensorsReady}
                  onClick={startCalibration}
                >
                  <Play size={16} />
                  {sensorsReady ? 'Start 14s Baseline Calibration' : 'Enable Camera & Mic (or Demo) First'}
                </button>
              </div>
            )}

            {phase === 'calibrating' && (
              <div className="question-box">
                <div className="question-meta">
                  <span>CALIBRATING YOUR PERSONAL VOCAL BASELINE</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    {Math.ceil(calibrationMsLeft / 1000)}s left
                  </span>
                </div>
                <p className="question-text">{calPrompt.text}</p>
                <p className="question-hint">{calPrompt.hint}</p>
                <div className="bar-track" style={{ marginTop: 14, height: 10 }}>
                  <div
                    className="bar-fill"
                    style={{ width: `${calProgressPct}%`, backgroundColor: 'var(--cyan)' }}
                  />
                </div>
              </div>
            )}

            {phase === 'active' && currentQ && (
              <div>
                <div className="question-box">
                  <div className="question-meta">
                    <span>ASK / ANSWER ALOUD NOW</span>
                    <span>{currentQ.category.toUpperCase()}</span>
                  </div>
                  <p className="question-text">{currentQ.text}</p>
                  <p className="question-hint">{currentQ.hint}</p>

                  <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" onClick={handleNextQuestion}>
                      <StepForward size={15} />
                      {currentQIdx + 1 >= questions.length ? 'Finish & View Report' : 'Save Answer & Next Question'}
                    </button>
                    <button className="btn" onClick={handleFinishEarly}>
                      Finish Now
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div style={{ marginTop: 10 }}>
              <StressGauge breakdown={liveBreakdown} />
            </div>

            {baseline && (
              <div className="delta-strip">
                <div className="delta-item">
                  Pulse vs Base
                  <strong style={{ color: activeBpm - baseline.meanBpm >= 10 ? '#fda4af' : '#6ee7b7' }}>
                    {activeBpm - baseline.meanBpm >= 0 ? '+' : ''}
                    {Math.round(activeBpm - baseline.meanBpm)} BPM
                  </strong>
                </div>
                <div className="delta-item">
                  Pitch vs Base
                  <strong style={{ color: 'var(--cyan)' }}>
                    {audio.pitchHz > 0 && baseline.meanPitchHz > 0
                      ? `${audio.pitchHz - baseline.meanPitchHz >= 0 ? '+' : ''}${Math.round(((audio.pitchHz - baseline.meanPitchHz) / baseline.meanPitchHz) * 100)}%`
                      : '0%'}
                  </strong>
                </div>
                <div className="delta-item">
                  Tremor vs Base
                  <strong style={{ color: '#c4b5fd' }}>
                    {audio.microTremorIndex - baseline.meanMicroTremor >= 0 ? '+' : ''}
                    {Math.round(audio.microTremorIndex - baseline.meanMicroTremor)}%
                  </strong>
                </div>
                <div className="delta-item">
                  HNR Clarity
                  <strong style={{ color: '#fcd34d' }}>{audio.hnrDb} dB</strong>
                </div>
              </div>
            )}

            <div className="transcript-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong style={{ fontSize: '0.8rem' }}>Live Transcript & Verbal Credibility Markers</strong>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                  {speechSupported ? 'Web Speech API' : 'Speech-to-Text unavailable in this browser'}
                </span>
              </div>
              <div style={{ color: transcript ? 'var(--text)' : 'var(--text-dim)', minHeight: 28, lineHeight: 1.45 }}>
                {transcript ||
                  (sensorsReady
                    ? 'Speak to see live transcription, hedging words, and over-emphasis phrases...'
                    : 'Waiting for microphone...')}
              </div>
              {(hedgingWords.length > 0 || oathWords.length > 0) && (
                <div className="tag-row">
                  {hedgingWords.map((w, idx) => (
                    <span key={w + idx} className="hedge-tag">
                      hedging: “{w}”
                    </span>
                  ))}
                  {oathWords.map((w, idx) => (
                    <span key={w + idx} className="oath-tag">
                      oath/emphasis: “{w}”
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="guide-footer">
        <div className="guide-card" style={{ borderColor: 'rgba(34,211,238,0.28)' }}>
          <h3 style={{ color: 'var(--cyan)' }}>🎙️ 7 Vocal Tone Biomarkers</h3>
          Measures Pitch F0, Jitter, Amplitude Shimmer, HNR Clarity, 8–14 Hz Micro-Tremor, Speaking Cadence, and 24-band FFT Spectrum directly in your browser.
        </div>
        <div className="guide-card" style={{ borderColor: 'rgba(16,185,129,0.28)' }}>
          <h3 style={{ color: 'var(--emerald)' }}>📷 Optical Pulse & Motion</h3>
          Tracks forehead/cheek skin ROI via CHROM rPPG (48–165 BPM), lower-face micro-tension, and blink spikes—plus optional Bluetooth HR strap support.
        </div>
        <div className="guide-card" style={{ borderColor: 'rgba(245,158,11,0.28)' }}>
          <h3 style={{ color: 'var(--amber)' }}>🔒 100% Private & Local</h3>
          Zero audio, video, or biometric telemetry leaves your device. Export detailed JSON session reports locally anytime.
        </div>
      </div>

      <footer className="author-footer">
        <div className="author-info">
          <span className="author-dot" />
          <span>
            Built by <strong>Naina Kumari</strong> • Acoustic DSP &amp; Biofeedback Engineering
          </span>
        </div>
        <div className="author-links">
          <a
            className="author-link linkedin"
            href="https://www.linkedin.com/in/naina-kumari-06373132b"
            target="_blank"
            rel="noreferrer"
          >
            LinkedIn
          </a>
          <a
            className="author-link github"
            href="https://github.com/Naina137"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
          <a className="author-link email" href="mailto:nainaguptaias407@gmail.com">
            Email
          </a>
        </div>
      </footer>
    </div>
  );
}

export default App;
