import type { AudioMetrics } from '../types';

/**
 * Advanced Real-Time Web Audio Vocal Stress & Tone Analyzer:
 * - RMS volume (dBFS) & adaptive noise floor
 * - Fundamental frequency (F0 pitch in Hz) via normalized autocorrelation
 * - Cycle-to-cycle Pitch Jitter (%) & Amplitude Shimmer (%)
 * - Harmonic-to-Noise Ratio (HNR in dB) for pressed/breathy vocal tension
 * - 8-14 Hz Physiological Micro-Tremor modulation index on vocal pitch/envelope
 * - Speaking cadence (syllable onset rate per second) & pitch variance
 * - Response latency (ms) & intra-answer hesitation pauses
 */
export class AudioStressAnalyzer {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private timeBuf: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  private freqBuf: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));

  private noiseFloorDb = -58;
  private recentPitches: Array<{ t: number; hz: number }> = [];
  private recentRms: number[] = [];
  private syllableTimestamps: number[] = [];
  private prevWasSyllablePeak = false;
  private prevRms = 0;

  private questionStartAt: number | null = null;
  private firstSpeechAt: number | null = null;
  private lastSpokeAt: number | null = null;
  private speechActiveMs = 0;
  private inPause = false;
  private hesitationPauses = 0;
  private lastTickAt = performance.now();

  public start(stream: MediaStream): void {
    this.stop();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.2;

    this.source = this.audioCtx.createMediaStreamSource(stream);
    this.source.connect(this.analyser);

    this.timeBuf = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    this.freqBuf = new Float32Array(new ArrayBuffer(this.analyser.frequencyBinCount * 4));
    this.lastTickAt = performance.now();
  }

  public stop(): void {
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    this.analyser = null;
  }

  public markQuestionStart(): void {
    this.questionStartAt = performance.now();
    this.firstSpeechAt = null;
    this.lastSpokeAt = null;
    this.speechActiveMs = 0;
    this.inPause = false;
    this.hesitationPauses = 0;
    this.recentPitches = [];
    this.recentRms = [];
    this.syllableTimestamps = [];
  }

  public sample(): AudioMetrics {
    const now = performance.now();
    const dt = Math.max(1, now - this.lastTickAt);
    this.lastTickAt = now;

    if (!this.analyser || !this.audioCtx) {
      return {
        rmsDb: -70,
        noiseFloorDb: this.noiseFloorDb,
        pitchHz: 0,
        pitchJitterPct: 0,
        shimmerPct: 0,
        hnrDb: 18,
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
    }

    this.analyser.getFloatTimeDomainData(this.timeBuf);
    this.analyser.getFloatFrequencyData(this.freqBuf);

    // 1. RMS & dBFS
    let sumSq = 0;
    for (let i = 0; i < this.timeBuf.length; i++) {
      const v = this.timeBuf[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.timeBuf.length);
    const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -80;

    // Adaptive noise floor
    const speechThresholdDb = Math.max(this.noiseFloorDb + 9, -46);
    const rawSpeaking = rmsDb > speechThresholdDb;
    if (!rawSpeaking && rmsDb > -75) {
      this.noiseFloorDb = this.noiseFloorDb * 0.98 + rmsDb * 0.02;
    }

    // Track response latency & pauses
    if (rawSpeaking) {
      this.speechActiveMs += dt;
      if (this.questionStartAt !== null && this.firstSpeechAt === null && this.speechActiveMs >= 100) {
        this.firstSpeechAt = now - 100;
      }
      if (this.inPause && this.firstSpeechAt !== null) {
        this.hesitationPauses += 1;
      }
      this.inPause = false;
      this.lastSpokeAt = now;

      // Track RMS buffer for shimmer & syllable onset
      this.recentRms.push(rms);
      if (this.recentRms.length > 28) this.recentRms.shift();

      const risingBurst = rms > this.prevRms * 1.28 && rmsDb > speechThresholdDb + 3;
      if (risingBurst && !this.prevWasSyllablePeak) {
        const lastSyll = this.syllableTimestamps[this.syllableTimestamps.length - 1] ?? 0;
        if (now - lastSyll > 130) {
          this.syllableTimestamps.push(now);
        }
        this.prevWasSyllablePeak = true;
      } else if (rms < this.prevRms * 0.92) {
        this.prevWasSyllablePeak = false;
      }
    } else {
      this.speechActiveMs = Math.max(0, this.speechActiveMs - dt * 0.5);
      if (this.firstSpeechAt !== null && this.lastSpokeAt !== null && now - this.lastSpokeAt > 420) {
        this.inPause = true;
      }
      this.prevWasSyllablePeak = false;
    }
    this.prevRms = rms;

    // Prune syllable window to last 4 seconds
    this.syllableTimestamps = this.syllableTimestamps.filter((t) => now - t <= 4000);
    const syllableRatePerSec = rawSpeaking
      ? Number((this.syllableTimestamps.length / 4).toFixed(1))
      : 0;

    // 2. Pitch F0 + Autocorrelation HNR
    const sampleRate = this.audioCtx.sampleRate;
    let pitchHz = 0;
    let hnrDb = 16;
    if (rawSpeaking) {
      const est = this.estimatePitchAndHnr(this.timeBuf, sampleRate);
      pitchHz = est.pitchHz;
      hnrDb = est.hnrDb;
      if (pitchHz > 0) {
        this.recentPitches.push({ t: now, hz: pitchHz });
        this.recentPitches = this.recentPitches.filter((p) => now - p.t <= 2600);
      }
    }

    // 3. Cycle-to-cycle Jitter (%) & Pitch Variance
    let pitchJitterPct = 0;
    let pitchVarianceHz = 0;
    let microTremorIndex = 0;
    if (this.recentPitches.length >= 5) {
      let diffSum = 0;
      let valSum = 0;
      for (let i = 1; i < this.recentPitches.length; i++) {
        diffSum += Math.abs(this.recentPitches[i].hz - this.recentPitches[i - 1].hz);
        valSum += this.recentPitches[i].hz;
      }
      const avgPitch = valSum / (this.recentPitches.length - 1);
      if (avgPitch > 0) {
        pitchJitterPct = Math.min(18, ((diffSum / (this.recentPitches.length - 1)) / avgPitch) * 100);
      }

      const sqVar =
        this.recentPitches.reduce((acc, p) => acc + (p.hz - avgPitch) ** 2, 0) /
        this.recentPitches.length;
      pitchVarianceHz = Math.round(Math.sqrt(sqVar));

      // 8-14 Hz micro-tremor energy on pitch oscillation series
      microTremorIndex = this.computeMicroTremor(this.recentPitches);
    }

    // 4. Shimmer (%) — frame-to-frame RMS amplitude instability
    let shimmerPct = 0;
    if (this.recentRms.length >= 5 && rawSpeaking) {
      let ampDiff = 0;
      let ampSum = 0;
      for (let i = 1; i < this.recentRms.length; i++) {
        ampDiff += Math.abs(this.recentRms[i] - this.recentRms[i - 1]);
        ampSum += this.recentRms[i];
      }
      const meanAmp = ampSum / (this.recentRms.length - 1);
      if (meanAmp > 1e-5) {
        shimmerPct = Math.min(28, ((ampDiff / (this.recentRms.length - 1)) / meanAmp) * 100);
      }
    }

    // 5. Spectral Centroid (Hz)
    let weightedSum = 0;
    let magSum = 0;
    const nyquist = sampleRate / 2;
    const binHz = nyquist / this.freqBuf.length;
    const maxBin = Math.min(this.freqBuf.length, Math.floor(4500 / binHz));
    for (let i = 2; i < maxBin; i++) {
      const dbVal = this.freqBuf[i];
      if (!Number.isFinite(dbVal) || dbVal < -95) continue;
      const mag = Math.pow(10, dbVal / 20);
      weightedSum += i * binHz * mag;
      magSum += mag;
    }
    const spectralCentroidHz = magSum > 1e-8 && rawSpeaking ? weightedSum / magSum : 0;

    // 6. Downsampled waveform & 24-band vocal frequency spectrum (80 Hz .. 4000 Hz)
    const waveform: number[] = [];
    const stride = Math.floor(this.timeBuf.length / 48);
    for (let i = 0; i < 48; i++) {
      waveform.push(this.timeBuf[i * stride] ?? 0);
    }

    const spectrum: number[] = [];
    const minSpecBin = Math.max(1, Math.floor(80 / binHz));
    const maxSpecBin = Math.min(this.freqBuf.length - 1, Math.floor(4000 / binHz));
    const bandWidth = Math.max(1, Math.floor((maxSpecBin - minSpecBin) / 24));
    for (let b = 0; b < 24; b++) {
      const startB = minSpecBin + b * bandWidth;
      const endB = Math.min(maxSpecBin, startB + bandWidth);
      let peakDb = -95;
      for (let k = startB; k <= endB; k++) {
        if (this.freqBuf[k] > peakDb) peakDb = this.freqBuf[k];
      }
      const norm = Math.min(1, Math.max(0, (peakDb + 85) / 60));
      spectrum.push(Number(norm.toFixed(2)));
    }

    const responseLatencyMs =
      this.questionStartAt !== null && this.firstSpeechAt !== null
        ? Math.max(0, Math.round(this.firstSpeechAt - this.questionStartAt))
        : null;

    return {
      rmsDb: Number(rmsDb.toFixed(1)),
      noiseFloorDb: Number(this.noiseFloorDb.toFixed(1)),
      pitchHz: Math.round(pitchHz),
      pitchJitterPct: Number(pitchJitterPct.toFixed(2)),
      shimmerPct: Number(shimmerPct.toFixed(2)),
      hnrDb: Number(hnrDb.toFixed(1)),
      microTremorIndex: Math.round(microTremorIndex),
      syllableRatePerSec,
      pitchVarianceHz,
      spectralCentroidHz: Math.round(spectralCentroidHz),
      isSpeaking: rawSpeaking,
      responseLatencyMs,
      hesitationPauses: this.hesitationPauses,
      waveform,
      spectrum,
    };
  }

  private estimatePitchAndHnr(buf: Float32Array, sampleRate: number): { pitchHz: number; hnrDb: number } {
    const minLag = Math.floor(sampleRate / 420);
    const maxLag = Math.min(Math.floor(sampleRate / 75), Math.floor(buf.length / 2));
    if (maxLag <= minLag) return { pitchHz: 0, hnrDb: 12 };

    let bestLag = -1;
    let bestCorr = 0;

    let energy0 = 0;
    for (let i = 0; i < maxLag; i++) {
      energy0 += buf[i] * buf[i];
    }
    if (energy0 < 1e-4) return { pitchHz: 0, hnrDb: 12 };

    for (let lag = minLag; lag <= maxLag; lag++) {
      let cross = 0;
      let energyLag = 0;
      for (let i = 0; i < maxLag; i++) {
        const a = buf[i];
        const b = buf[i + lag];
        cross += a * b;
        energyLag += b * b;
      }
      const denom = Math.sqrt(energy0 * energyLag);
      const corr = denom > 1e-7 ? cross / denom : 0;
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }

    // Harmonic-to-Noise Ratio from normalized autocorrelation peak: HNR = 10 * log10(R / (1 - R))
    const clampedR = Math.min(0.985, Math.max(0.15, bestCorr));
    const hnrDb = Math.max(0, Math.min(26, 10 * Math.log10(clampedR / (1 - clampedR)) + 8));

    if (bestCorr < 0.56 || bestLag <= 0) {
      return { pitchHz: 0, hnrDb };
    }

    return { pitchHz: sampleRate / bestLag, hnrDb };
  }

  private computeMicroTremor(samples: Array<{ t: number; hz: number }>): number {
    if (samples.length < 8) return 0;
    const meanHz = samples.reduce((s, p) => s + p.hz, 0) / samples.length;
    if (meanHz <= 0) return 0;

    // Detrended relative deviations
    const devs = samples.map((p) => (p.hz - meanHz) / meanHz);
    const t0 = samples[0].t;
    let bandPower = 0;
    const freqs = [8.5, 10.0, 11.5, 13.0];

    for (const f of freqs) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < samples.length; i++) {
        const sec = (samples[i].t - t0) / 1000;
        const angle = 2 * Math.PI * f * sec;
        re += devs[i] * Math.cos(angle);
        im -= devs[i] * Math.sin(angle);
      }
      bandPower += (re * re + im * im) / samples.length;
    }

    return Math.min(100, bandPower * 1800);
  }
}
