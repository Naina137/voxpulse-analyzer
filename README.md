# VeriPulse — Vocal Tone, Stress & Biofeedback Analyzer

A real-time browser-based biofeedback and vocal-tone analysis application built with React, TypeScript, Vite, Web Audio API, Canvas rPPG, Web Bluetooth, and Web Speech API.

> **Honest Science Note:** No camera or microphone app can prove truth vs. lie with 100% certainty. VeriPulse measures real physiological stress, vocal tension, and cognitive hesitation against a user's own calibrated baseline as a probabilistic credibility and stress indicator.

## Features

- **14s Personal Baseline Calibration:** Learns your normal resting heart rate, HRV, voice pitch, jitter, shimmer, HNR, 8–14 Hz micro-tremor, speaking cadence, and facial micro-motion.
- **7-Biomarker Vocal Tone Engine (`src/engines/audioAnalyzer.ts`):**
  - Autocorrelation Pitch ($F_0$ in Hz)
  - Pitch Jitter (%) & Amplitude Shimmer (%)
  - Harmonic-to-Noise Ratio (HNR in dB)
  - 8–14 Hz Vocal Micro-Tremor Index
  - Syllable Cadence (syll/s)
  - Response Latency (ms) & Hesitation Pauses
- **Optical rPPG & Facial Micro-Tension (`src/engines/visionAnalyzer.ts`):**
  - YCbCr forehead/cheek ROI tracking + CHROM rPPG pulse & HRV estimation
  - Lighting check, micro-motion, and eye-band blink rate estimation
- **Optional Bluetooth Heart Rate Support (`src/engines/bleHeartRate.ts`):**
  - Web Bluetooth GATT `heart_rate` (`0x180D` / `0x2A37`) with RR-interval RMSSD HRV
- **Verbal Credibility Markers (`src/engines/speechConsistency.ts`):**
  - Live Web Speech API transcript with English & Hinglish hedging and over-emphasis/oath phrase detection
- **3 Session Modes + JSON Report Export:**
  - Truth / Bluff Tone Analyzer, Interview Confidence Coach, Stress & Tension Check, plus Simulated Demo Mode

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in Chrome or Edge and click **Enable Camera & Mic** (or **Try Simulated Demo**).
