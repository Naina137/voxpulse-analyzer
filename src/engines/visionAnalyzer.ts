import type { RoiBox, VisionMetrics } from '../types';

interface RgbSample {
  t: number; // ms
  r: number;
  g: number;
  b: number;
}

/**
 * Real-time Webcam Vision & rPPG Engine:
 * - Detects skin-tone ROI in the central face area (forehead/cheek zone)
 * - Extracts CHROM-based remote photoplethysmography (rPPG) pulse signal
 * - Computes dominant Heart Rate (BPM) & SNR confidence via DFT (45..170 BPM)
 * - Estimates beat-to-beat HRV (RMSSD) when pulse SNR is reliable
 * - Measures head/facial micro-motion, eye-band blink spikes, and lighting quality
 */
export class VisionStressAnalyzer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private prevFaceGray: Float32Array | null = null;
  private prevEyeLum = 0;
  private lastBlinkAt = 0;
  private blinkTimestamps: number[] = [];

  private rgbBuffer: RgbSample[] = [];
  private rppgWaveform: number[] = [];
  private smoothedBpm = 72;
  private smoothedHrv = 38;
  private smoothedConfidence = 0;
  private lastBpmComputeAt = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 160;
    this.canvas.height = 120;
    const context = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('Could not create 2D canvas context for vision analysis');
    }
    this.ctx = context;
  }

  public reset(): void {
    this.rgbBuffer = [];
    this.rppgWaveform = [];
    this.prevFaceGray = null;
    this.blinkTimestamps = [];
    this.smoothedConfidence = 0;
  }

  public processFrame(video: HTMLVideoElement): VisionMetrics {
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return this.emptyMetrics();
    }

    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.drawImage(video, 0, 0, w, h);
    const frame = this.ctx.getImageData(0, 0, w, h).data;

    // Central expected face zone: x [0.28..0.72], y [0.12..0.82]
    const fx0 = Math.floor(w * 0.28);
    const fx1 = Math.floor(w * 0.72);
    const fy0 = Math.floor(h * 0.12);
    const fy1 = Math.floor(h * 0.82);

    // Locate skin-pixel bounding box & forehead/cheek averages
    let skinCount = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = fx1;
    let maxX = fx0;
    let minY = fy1;
    let maxY = fy0;

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumSum = 0;

    for (let y = fy0; y < fy1; y++) {
      for (let x = fx0; x < fx1; x++) {
        const idx = (y * w + x) * 4;
        const r = frame[idx];
        const g = frame[idx + 1];
        const b = frame[idx + 2];

        // YCbCr skin heuristic
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum > 35 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 178) {
          skinCount++;
          sumX += x;
          sumY += y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;

          // Prioritize upper 55% of face box (forehead + upper cheeks) for cleaner rPPG
          if (y < fy0 + (fy1 - fy0) * 0.62) {
            rSum += r;
            gSum += g;
            bSum += b;
            lumSum += lum;
          }
        }
      }
    }

    const totalSearchPixels = (fx1 - fx0) * (fy1 - fy0);
    const skinRatio = skinCount / Math.max(1, totalSearchPixels);
    const hasFace = skinRatio > 0.08;

    let roiBox: RoiBox | null = null;
    if (hasFace) {
      const bw = Math.max(24, maxX - minX);
      const bh = Math.max(28, maxY - minY);
      roiBox = {
        x: minX / w,
        y: minY / h,
        w: bw / w,
        h: bh / h,
      };
    } else {
      // Fallback central forehead ROI
      roiBox = { x: 0.36, y: 0.18, w: 0.28, h: 0.44 };
    }

    // Fallback RGB average if skin segmentation was sparse
    let meanR = 0;
    let meanG = 0;
    let meanB = 0;
    let meanLum = 0;
    const upperSamples = Math.max(1, Math.floor(skinCount * 0.55));
    if (hasFace && gSum > 0) {
      meanR = rSum / upperSamples;
      meanG = gSum / upperSamples;
      meanB = bSum / upperSamples;
      meanLum = lumSum / upperSamples;
    } else {
      let c = 0;
      const rx0 = Math.floor(w * 0.38);
      const rx1 = Math.floor(w * 0.62);
      const ry0 = Math.floor(h * 0.2);
      const ry1 = Math.floor(h * 0.44);
      for (let y = ry0; y < ry1; y++) {
        for (let x = rx0; x < rx1; x++) {
          const idx = (y * w + x) * 4;
          meanR += frame[idx];
          meanG += frame[idx + 1];
          meanB += frame[idx + 2];
          meanLum += 0.299 * frame[idx] + 0.587 * frame[idx + 1] + 0.114 * frame[idx + 2];
          c++;
        }
      }
      meanR /= Math.max(1, c);
      meanG /= Math.max(1, c);
      meanB /= Math.max(1, c);
      meanLum /= Math.max(1, c);
    }

    // Lighting quality score (ideal face luminance ~95..185)
    const lightingScore =
      meanLum < 45
        ? Math.max(10, (meanLum / 45) * 45)
        : meanLum > 225
          ? Math.max(20, 100 - (meanLum - 225) * 2)
          : Math.min(100, 65 + (1 - Math.abs(meanLum - 135) / 95) * 35);

    // Motion & facial micro-tension inside face zone
    const zoneW = fx1 - fx0;
    const zoneH = fy1 - fy0;
    const currGray = new Float32Array(zoneW * zoneH);
    let motionAccum = 0;
    let lowerFaceAccum = 0;
    let eyeBandLum = 0;
    let eyeBandCount = 0;

    const eyeY0 = fy0 + Math.floor(zoneH * 0.2);
    const eyeY1 = fy0 + Math.floor(zoneH * 0.42);
    const lowerY0 = fy0 + Math.floor(zoneH * 0.58);

    let p = 0;
    for (let y = fy0; y < fy1; y++) {
      for (let x = fx0; x < fx1; x++) {
        const idx = (y * w + x) * 4;
        const lum = 0.299 * frame[idx] + 0.587 * frame[idx + 1] + 0.114 * frame[idx + 2];
        currGray[p] = lum;

        if (y >= eyeY0 && y <= eyeY1) {
          eyeBandLum += lum;
          eyeBandCount++;
        }

        if (this.prevFaceGray) {
          const diff = Math.abs(lum - this.prevFaceGray[p]);
          motionAccum += diff;
          if (y >= lowerY0) {
            lowerFaceAccum += diff;
          }
        }
        p++;
      }
    }
    this.prevFaceGray = currGray;

    const avgMotionDiff = motionAccum / Math.max(1, currGray.length);
    const motionIndex = Math.min(100, Math.round(avgMotionDiff * 5.2));
    const lowerFaceDiff = lowerFaceAccum / Math.max(1, currGray.length * 0.42);
    const facialTensionIndex = Math.min(100, Math.round(lowerFaceDiff * 6.0));

    // Simple eye-band transient blink detector
    const now = performance.now();
    const avgEyeLum = eyeBandLum / Math.max(1, eyeBandCount);
    if (this.prevEyeLum > 0) {
      const eyeDelta = Math.abs(avgEyeLum - this.prevEyeLum);
      if (eyeDelta > 3.4 && motionIndex < 42 && now - this.lastBlinkAt > 260) {
        this.lastBlinkAt = now;
        this.blinkTimestamps.push(now);
      }
    }
    this.prevEyeLum = avgEyeLum;
    this.blinkTimestamps = this.blinkTimestamps.filter((t) => now - t <= 60_000);
    const blinkRatePerMin =
      this.blinkTimestamps.length > 0
        ? Math.min(48, Math.round(this.blinkTimestamps.length * (60_000 / Math.max(15_000, Math.min(60_000, now - (this.blinkTimestamps[0] ?? now) + 5_000)))))
        : 14;

    // Push RGB sample to sliding 11-second buffer
    if (hasFace || lightingScore > 30) {
      this.rgbBuffer.push({ t: now, r: meanR, g: meanG, b: meanB });
      const cutoff = now - 11_000;
      while (this.rgbBuffer.length > 0 && this.rgbBuffer[0].t < cutoff) {
        this.rgbBuffer.shift();
      }
    }

    // Recompute rPPG pulse every ~350ms when we have >= 4 seconds of frames
    if (this.rgbBuffer.length >= 45 && now - this.lastBpmComputeAt > 350) {
      this.lastBpmComputeAt = now;
      this.computeRppg(hasFace, motionIndex, lightingScore);
    }

    return {
      rppgBpm: Math.round(this.smoothedBpm),
      rppgConfidence: Number(this.smoothedConfidence.toFixed(2)),
      rppgHrvMs: Math.round(this.smoothedHrv),
      motionIndex,
      blinkRatePerMin,
      facialTensionIndex,
      lightingScore: Math.round(lightingScore),
      rppgWaveform: this.rppgWaveform.slice(-64),
      roiBox,
    };
  }

  private computeRppg(hasFace: boolean, motionIndex: number, lightingScore: number): void {
    const n = this.rgbBuffer.length;
    if (n < 45) return;

    // Resample onto uniform 30 Hz grid using linear interpolation for clean FFT
    const startT = this.rgbBuffer[0].t;
    const endT = this.rgbBuffer[n - 1].t;
    const spanSec = (endT - startT) / 1000;
    if (spanSec < 3.5) return;

    const fs = 30;
    const m = Math.min(300, Math.floor(spanSec * fs));
    const rs = new Float64Array(m);
    const gs = new Float64Array(m);
    const bs = new Float64Array(m);

    let srcIdx = 0;
    for (let i = 0; i < m; i++) {
      const targetT = startT + (i / fs) * 1000;
      while (srcIdx < n - 2 && this.rgbBuffer[srcIdx + 1].t < targetT) {
        srcIdx++;
      }
      const a = this.rgbBuffer[srcIdx];
      const b = this.rgbBuffer[Math.min(n - 1, srcIdx + 1)];
      const denom = Math.max(1, b.t - a.t);
      const alpha = Math.min(1, Math.max(0, (targetT - a.t) / denom));
      rs[i] = a.r + (b.r - a.r) * alpha;
      gs[i] = a.g + (b.g - a.g) * alpha;
      bs[i] = a.b + (b.b - a.b) * alpha;
    }

    // CHROM signal extraction: X = 3R - 2G, Y = 1.5R + G - 1.5B (normalized by temporal mean)
    const meanR = mean(rs) || 1;
    const meanG = mean(gs) || 1;
    const meanB = mean(bs) || 1;

    const xSig = new Float64Array(m);
    const ySig = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const rn = rs[i] / meanR - 1;
      const gn = gs[i] / meanG - 1;
      const bn = bs[i] / meanB - 1;
      xSig[i] = 3 * rn - 2 * gn;
      ySig[i] = 1.5 * rn + gn - 1.5 * bn;
    }

    const stdX = stdDev(xSig);
    const stdY = stdDev(ySig) || 1;
    const alpha = stdX / stdY;
    const rawPulse = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      rawPulse[i] = xSig[i] - alpha * ySig[i];
    }

    // Detrend with moving average (window ~0.65s -> 20 samples) + smooth (window 3)
    const detrended = movingDetrend(rawPulse, 20);
    const filtered = movingSmooth(detrended, 4);

    // Save normalized waveform for live UI chart
    const wfStd = stdDev(filtered) || 1;
    this.rppgWaveform = Array.from(filtered.slice(-64), (v) => Math.max(-2.5, Math.min(2.5, v / wfStd)));

    // DFT over physiological heart-rate band: 0.80 Hz (48 BPM) .. 2.75 Hz (165 BPM)
    const minFreq = 0.8;
    const maxFreq = 2.75;
    const stepHz = 0.025; // 1.5 BPM resolution

    let bestFreq = 1.2;
    let bestPower = 0;
    let totalPower = 0;
    let freqCount = 0;

    for (let f = minFreq; f <= maxFreq; f += stepHz) {
      let re = 0;
      let im = 0;
      const omega = 2 * Math.PI * f;
      for (let i = 0; i < m; i++) {
        // Hann window reduces spectral leakage
        const win = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (m - 1)));
        const val = filtered[i] * win;
        const angle = omega * (i / fs);
        re += val * Math.cos(angle);
        im -= val * Math.sin(angle);
      }
      const power = re * re + im * im;
      totalPower += power;
      freqCount++;
      if (power > bestPower) {
        bestPower = power;
        bestFreq = f;
      }
    }

    const avgPower = totalPower / Math.max(1, freqCount);
    const snr = avgPower > 0 ? bestPower / avgPower : 0;

    // Confidence penalized by low lighting, missing skin ROI, or high head movement
    const rawConf = Math.min(1, Math.max(0, (snr - 1.8) / 5.5));
    const motionPenalty = motionIndex > 35 ? Math.max(0.2, 1 - (motionIndex - 35) / 60) : 1;
    const lightPenalty = lightingScore < 45 ? 0.45 : 1;
    const facePenalty = hasFace ? 1 : 0.25;
    const conf = rawConf * motionPenalty * lightPenalty * facePenalty;

    this.smoothedConfidence = this.smoothedConfidence * 0.7 + conf * 0.3;

    const candidateBpm = bestFreq * 60;
    if (conf > 0.22 && candidateBpm >= 48 && candidateBpm <= 165) {
      this.smoothedBpm = this.smoothedBpm * 0.78 + candidateBpm * 0.22;
    }

    // Approximate HRV (RMSSD) from waveform peaks when signal is stable
    const peakTimesMs: number[] = [];
    const minPeakGapSamples = Math.floor(fs * 0.38);
    let lastPeakIdx = -minPeakGapSamples;
    for (let i = 2; i < m - 2; i++) {
      if (
        filtered[i] > filtered[i - 1] &&
        filtered[i] > filtered[i + 1] &&
        filtered[i] > wfStd * 0.35 &&
        i - lastPeakIdx >= minPeakGapSamples
      ) {
        peakTimesMs.push((i / fs) * 1000);
        lastPeakIdx = i;
      }
    }
    if (peakTimesMs.length >= 4 && conf > 0.28) {
      const ibis: number[] = [];
      for (let i = 1; i < peakTimesMs.length; i++) {
        const ibi = peakTimesMs[i] - peakTimesMs[i - 1];
        if (ibi >= 380 && ibi <= 1250) ibis.push(ibi);
      }
      if (ibis.length >= 3) {
        let sqDiff = 0;
        for (let i = 1; i < ibis.length; i++) {
          const d = ibis[i] - ibis[i - 1];
          sqDiff += d * d;
        }
        const rmssd = Math.min(110, Math.max(12, Math.sqrt(sqDiff / (ibis.length - 1))));
        this.smoothedHrv = this.smoothedHrv * 0.75 + rmssd * 0.25;
      }
    }
  }

  private emptyMetrics(): VisionMetrics {
    return {
      rppgBpm: Math.round(this.smoothedBpm),
      rppgConfidence: 0,
      rppgHrvMs: Math.round(this.smoothedHrv),
      motionIndex: 0,
      blinkRatePerMin: 14,
      facialTensionIndex: 0,
      lightingScore: 0,
      rppgWaveform: [],
      roiBox: null,
    };
  }
}

function mean(arr: Float64Array): number {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return arr.length ? s / arr.length : 0;
}

function stdDev(arr: Float64Array): number {
  const m = mean(arr);
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    s += d * d;
  }
  return arr.length ? Math.sqrt(s / arr.length) : 0;
}

function movingDetrend(arr: Float64Array, win: number): Float64Array {
  const out = new Float64Array(arr.length);
  const half = Math.floor(win / 2);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(0, i - half);
    const end = Math.min(arr.length - 1, i + half);
    let s = 0;
    for (let j = start; j <= end; j++) s += arr[j];
    out[i] = arr[i] - s / (end - start + 1);
  }
  return out;
}

function movingSmooth(arr: Float64Array, win: number): Float64Array {
  const out = new Float64Array(arr.length);
  const half = Math.floor(win / 2);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(0, i - half);
    const end = Math.min(arr.length - 1, i + half);
    let s = 0;
    for (let j = start; j <= end; j++) s += arr[j];
    out[i] = s / (end - start + 1);
  }
  return out;
}
