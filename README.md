<div align="center">

# 💓 VeriPulse — Vocal Tone, Stress & Biofeedback Analyzer

**Real-Time Multi-Signal Vocal Stress, Optical Pulse (rPPG), Cognitive Load & Biofeedback Dashboard**

![React](https://img.shields.io/badge/React-19-22d3ee?style=for-the-badge&logo=react&logoColor=080c14)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white)
![WebAudio](https://img.shields.io/badge/Web_Audio-DSP_7_Biomarkers-10b981?style=for-the-badge)
![WebBluetooth](https://img.shields.io/badge/Web_Bluetooth-BLE_HR_&_HRV-f43f5e?style=for-the-badge&logo=bluetooth&logoColor=white)
![Privacy](https://img.shields.io/badge/100%25_Local-No_Server_Upload-f59e0b?style=for-the-badge)

</div>

---

> [!IMPORTANT]
> **Honest Science & Ethical Disclaimer**
>
> No smartphone, webcam, or voice analyzer can **prove** truth vs. deception with 100% certainty. Even clinical polygraphs measure physiological arousal rather than "lies" directly.
>
> **VeriPulse** is designed as a **transparent stress, vocal-tension, and cognitive-load biofeedback tool** (for wellness self-awareness, interview preparation, and bluff-challenge games)—**not** for legal, medical, employment, or high-stakes investigative decisions.

---

## ✨ What Makes VeriPulse Real & Useful?

Instead of random outputs, VeriPulse first records a **14-second Personal Baseline Calibration** (learning *your* calm resting heart rate, HRV, voice pitch, jitter, shimmer, micro-tremor, cadence, and facial movement) and then evaluates live answers using **Z-score deviations** across four independent channels:

```mermaid
flowchart LR
  A["🎙️ Microphone\n(Web Audio DSP)"] --> E["🧠 14s Baseline\nCalibration\n(μ, σ Profile)"]
  B["📷 Webcam\n(CHROM rPPG + Motion)"] --> E
  C["⌚ BLE HR Strap / Watch\n(Optional GATT 0x180D)"] --> E
  D["🗣️ Live Speech\n(Web Speech API)"] --> F["📊 Z-Score Fusion &\nVocal Tone Verdict"]
  E --> F
  F --> G["🎯 Live Stress Index (0–100%)\n+ Credibility Cues\n+ JSON Session Report"]
```

---

## 🔬 7-Biomarker Vocal Tone & Biofeedback Engine

| Channel | Signal / Biomarker | How It Is Measured | What It Indicates |
| :--- | :--- | :--- | :--- |
| 🎙️ **Vocal Tone** | **Fundamental Pitch ($F_0$)** | Normalized Autocorrelation (`75–420 Hz`) | Sudden pitch rise/drop vs. personal baseline |
| 🎙️ **Vocal Tone** | **Pitch Jitter (%)** | Cycle-to-cycle frequency perturbation | Vocal-fold micro-instability under tension |
| 🎙️ **Vocal Tone** | **Amplitude Shimmer (%)** | Frame-to-frame RMS amplitude variation | Breath/loudness instability during stress |
| 🎙️ **Vocal Tone** | **8–14 Hz Micro-Tremor** | DFT band power in `8.5–13 Hz` pitch modulation | Physiological vocal tremor response |
| 🎙️ **Vocal Tone** | **Harmonic-to-Noise Ratio (dB)** | Autocorrelation harmonic peak ratio | Pressed / strained vs. relaxed vocal quality |
| 🎙️ **Vocal Tone** | **Speaking Cadence (`syll/s`)** | Syllabic burst onset rate over 4s window | Cognitive slowing or nervous rushing |
| 🎙️ **Vocal Tone** | **24-Band FFT Spectrum** | Live `80 Hz – 4000 Hz` spectral energy + centroid | Real-time vocal brightness & harshness |
| 🧠 **Cognitive** | **Response Latency & Pauses** | Time to first speech (`>1.15s`) + `>420ms` gaps | Hesitation and cognitive fabrication load |
| 🗣️ **Linguistic** | **Hedging & Oath Markers** | English + Hinglish keyword tracker | Uncertainty (`maybe`, `shayad`) & over-emphasis (`kasam se`, `believe me`) |
| ❤️ **Cardio** | **Heart Rate & HRV (RMSSD)** | CHROM rPPG (`48–165 BPM`) or BLE GATT `0x2A37` | Sympathetic nervous system arousal |
| 📷 **Motor** | **Facial Micro-Tension & Blinks** | YCbCr skin ROI + frame-delta optical motion | Lower-face tension, fidgeting & blink spikes |

---

## 🎮 3 Built-In Session Modes

1. **🎭 Truth / Bluff Tone Analyzer** — Compares vocal tone consistency, micro-tremor, shimmer, pauses, and oath phrases against your baseline (`Steady / Truth-Consistent Tone` vs. `Guarded / Uncertain` vs. `High Vocal Stress / Possible Bluff Risk`).
2. **💼 Interview Confidence Coach** — Evaluates composure, response delay, and pitch stability on high-pressure interview questions.
3. **🌿 Stress & Tension Check** — Bilingual (Hindi/English) wellness prompts to monitor acute tension, pulse elevation, and recovery.
4. **🧪 Simulated Demo Mode** — Includes an interactive **Simulated Arousal / Vocal Stress** slider (`5%–95%`) to preview calibration, live spectrum bars, waveforms, and report generation without a camera/mic.

---

## 🗂️ Project Structure

```text
veripulse-analyzer/
├── index.html
├── package.json
├── src/
│   ├── App.tsx                       # Main live dashboard, calibration & question loop
│   ├── styles.css                    # Dark telemetry theme & color-coded metric accents
│   ├── types.ts                      # Strict TypeScript interfaces for all sensor metrics
│   ├── components/
│   │   ├── SignalCharts.tsx          # rPPG pulse trace, mic waveform & 24-band FFT spectrum
│   │   ├── StressGauge.tsx           # Radial stress gauge + Vocal Tone Credibility card
│   │   └── SessionReport.tsx         # Question-by-question breakdown + JSON report export
│   └── engines/
│       ├── audioAnalyzer.ts          # Web Audio DSP (F0, Jitter, Shimmer, HNR, Tremor, FFT)
│       ├── visionAnalyzer.ts         # YCbCr ROI tracker, CHROM rPPG, motion & blink rate
│       ├── bleHeartRate.ts           # Web Bluetooth GATT Heart Rate & RR-interval HRV client
│       ├── speechConsistency.ts      # Web Speech API transcript + English/Hinglish markers
│       └── stressScorer.ts           # Personal baseline builder & Z-score fusion engine
```

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start development server
npm run dev
```

Open **`http://localhost:5173/`** in **Google Chrome** or **Microsoft Edge** *(recommended for Web Audio, Web Speech API, and Web Bluetooth support)*.

### 💡 Tips for Best Live Accuracy
- Sit facing a **steady front light source** (avoid bright windows behind you) for clean rPPG pulse tracking.
- Use a **quiet room** so the adaptive microphone noise floor stays low.
- Pair a **Bluetooth Heart Rate strap or smartwatch** via **Pair BLE HR Band** for clinical-grade BPM & RMSSD HRV.

---

## 🛠️ Build & Typecheck

```bash
npm run build
```

Runs `tsc --noEmit && vite build` to produce an optimized static bundle in `dist/`.
