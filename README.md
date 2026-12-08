<div align="center">

# 💓 VoxPulse — Vocal Tone, Stress & Biofeedback Analyzer

**Real-Time Multi-Signal Vocal Tone Credibility, Optical Pulse (rPPG), Cognitive Load & Biofeedback Studio**

![React](https://img.shields.io/badge/React-19-22d3ee?style=for-the-badge&logo=react&logoColor=080c14)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white)
![WebAudio](https://img.shields.io/badge/Web_Audio-7_Biomarkers_+_24--Band_FFT-10b981?style=for-the-badge)
![WebBluetooth](https://img.shields.io/badge/Web_Bluetooth-BLE_HR_&_RMSSD_HRV-f43f5e?style=for-the-badge&logo=bluetooth&logoColor=white)
![Privacy](https://img.shields.io/badge/100%25_Local-Zero_Cloud_Upload-f59e0b?style=for-the-badge)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Naina_Kumari-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/naina-kumari-06373132b)
[![GitHub](https://img.shields.io/badge/GitHub-Naina137-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Naina137)

</div>

---

> [!IMPORTANT]
> **Honest Science & Ethical Disclaimer**
>
> No smartphone, webcam, or voice analyzer can **prove** truth vs. deception with 100% certainty. Even clinical polygraphs measure physiological arousal rather than "lies" directly.
>
> **VoxPulse** is built as a **transparent stress, vocal-tension, and cognitive-load biofeedback tool** (for wellness self-awareness, interview preparation, and bluff-challenge games)—**not** for legal, medical, employment, or high-stakes investigative decisions.

---

## ✨ Why VoxPulse?

Instead of random outputs, VoxPulse first runs a **14-second Personal Baseline Calibration** (learning *your* calm resting heart rate, HRV, voice pitch, jitter, shimmer, micro-tremor, speaking cadence, and facial movement) and then evaluates every live response using **Z-score deviations** across four independent channels:

```mermaid
flowchart LR
  A["🎙️ Microphone\n(Web Audio DSP + 24-Band FFT)"] --> E["🧠 14s Baseline\nCalibration\n(Personal μ, σ)"]
  B["📷 Webcam\n(CHROM rPPG + Motion)"] --> E
  C["⌚ BLE HR Strap / Watch\n(Optional GATT 0x180D)"] --> E
  D["🗣️ Live Speech\n(Web Speech API)"] --> F["📊 Z-Score Fusion &\nVocal Tone Verdict"]
  E --> F
  F --> G["🎯 Live Stress Index (0–100%)\n+ Credibility Cues\n+ JSON Session Report"]
```

---

## 🔄 Session Flow

```mermaid
sequenceDiagram
  participant U as User
  participant S as Sensors (Mic / Cam / BLE)
  participant C as 14s Calibration Engine
  participant Z as Z-Score & Tone Scorer
  U->>S: Enable Camera & Mic (or Simulated Demo)
  U->>C: Answer 2 neutral calibration prompts (14s)
  C->>Z: Lock personal baseline (μ, σ)
  loop For each question
    U->>S: Speak answer aloud
    S->>Z: Stream 7 vocal biomarkers + rPPG/BLE HR + motion + transcript
    Z-->>U: Live Stress Index, Truth-Consistency %, Reason Cues & Delta Strip
  end
  U->>Z: Finish Session
  Z-->>U: Full Question-by-Question Report + JSON Export
```

---

## 🔬 7-Biomarker Vocal Tone & Multi-Sensor Telemetry

| Channel | Biomarker / Signal | DSP / Sensor Implementation | What It Captures |
| :--- | :--- | :--- | :--- |
| 🎙️ **Vocal Tone** | **Fundamental Pitch ($F_0$)** | Normalized Autocorrelation (`75–420 Hz`) | Sudden upward/downward pitch shift vs. baseline |
| 🎙️ **Vocal Tone** | **Pitch Jitter (%)** | Cycle-to-cycle frequency perturbation | Vocal-fold micro-instability under tension |
| 🎙️ **Vocal Tone** | **Amplitude Shimmer (%)** | Frame-to-frame RMS amplitude variation | Loudness/breath instability during stress |
| 🎙️ **Vocal Tone** | **8–14 Hz Micro-Tremor** | DFT band power across `8.5–13.0 Hz` pitch curve | Physiological vocal micro-tremor modulation |
| 🎙️ **Vocal Tone** | **Harmonic-to-Noise Ratio (dB)** | Autocorrelation harmonic peak ratio (`0–26 dB`) | Pressed / strained vs. relaxed vocal quality |
| 🎙️ **Vocal Tone** | **Speaking Cadence (`syll/s`)** | Syllabic onset bursts over sliding 4s window | Cognitive slowing (`-24%+`) or nervous rushing (`+28%+`) |
| 🎙️ **Vocal Tone** | **24-Band FFT Spectrum** | Live `80 Hz – 4000 Hz` bins + Spectral Centroid | Real-time vocal brightness and harmonic energy |
| 🧠 **Cognitive** | **Latency & Hesitation Pauses** | Time to first speech (`>1.15s`) + `>420ms` gaps | Cognitive planning delay and mid-answer stalls |
| 🗣️ **Linguistic** | **Hedging & Oath Markers** | English + Hinglish keyword matcher | Uncertainty (`maybe`, `shayad`) & over-emphasis (`kasam se`, `believe me`) |
| ❤️ **Cardio** | **Heart Rate & HRV (RMSSD)** | CHROM rPPG (`48–165 BPM`) or BLE GATT `0x2A37` | Sympathetic nervous system arousal |
| 📷 **Motor** | **Facial Tension & Blinks** | YCbCr skin ROI + frame-delta optical motion | Lower-face micro-tension, fidgeting & blink spikes |

---

## 🎯 Scoring Bands & Vocal Tone Credibility

| Color Band | Stress Index | Tone Verdict Classification | Typical Signals Observed |
| :---: | :---: | :--- | :--- |
| 🟢 **Calm** | `0% – 25%` | **Steady / Truth-Consistent Tone** | Pitch, shimmer, cadence & latency match calm baseline |
| 🔵 **Mild** | `26% – 47%` | **Steady / Guarded Transition** | Light engagement or minor pitch/cadence drift |
| 🟠 **Elevated** | `48% – 71%` | **Guarded / Uncertain Vocal Tone** | Noticeable hesitation delay, pauses, or jitter/shimmer rise |
| 🔴 **High** | `72% – 100%` | **High Vocal Stress / Possible Bluff Risk** | Multi-biomarker spike (pitch shift + micro-tremor + cardio/latency) |

### Fusion Formula Weights
- **Vocal Tone Credibility Verdict:** `48% Vocal Stress + 34% Cognitive Load + 18% Cardiovascular Arousal`
- **Overall Stress Index:** Dynamically weighted across Cardiovascular (prioritized when BLE HR is paired), Vocal Tone (prioritized during active speech), Cognitive Load, and Motor/Facial Tension, paired with a live **Signal Quality Confidence %**.

---

## 🎮 3 Built-In Session Modes (+ Simulated Demo)

1. **🎭 Truth / Bluff Tone Analyzer** — Highlights pitch shifts, shimmer, 8–14 Hz micro-tremor, response delays, and unprompted oath phrases (`kasam se`, `honestly`, `believe me`).
2. **💼 Interview Confidence Coach** — Evaluates composure, cadence stability, and hesitation under pressure.
3. **🌿 Stress & Tension Check** — Bilingual (Hindi/English) prompts to track acute stress and recovery.
4. **🧪 Simulated Demo Mode** — Interactive **Simulated Arousal / Vocal Stress (`5%–95%`)** slider to test calibration, live FFT bars, reason cue pills, and JSON reporting without a webcam or mic.

---

## 🌐 Browser & Hardware Compatibility

| Feature | Chrome / Edge (Desktop) | Mobile Chrome (Android) | Safari / Firefox |
| :--- | :---: | :---: | :---: |
| Camera CHROM rPPG & Motion | ✅ Full | ✅ Full | ✅ Full |
| Web Audio 7-Biomarker DSP & FFT | ✅ Full | ✅ Full | ✅ Full |
| Live Speech Transcript (`en-IN`) | ✅ Full | ✅ Full | ⚠️ Limited |
| Web Bluetooth Heart Rate (`0x180D`) | ✅ Full | ✅ Full | ❌ Not Supported |

---

## 🗂️ Project Structure

```text
voxpulse-analyzer/
├── index.html
├── package.json
├── src/
│   ├── App.tsx                       # Live dashboard, calibration, delta strip & question loop
│   ├── styles.css                    # Dark telemetry theme & color-coded metric accents
│   ├── types.ts                      # Strict TypeScript interfaces for all sensor metrics
│   ├── components/
│   │   ├── SignalCharts.tsx          # rPPG pulse trace, mic waveform & 24-band FFT spectrum
│   │   ├── StressGauge.tsx           # Radial stress gauge, band legend & Tone Verdict card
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
# 1. Clone the repository
git clone https://github.com/Naina137/voxpulse-analyzer.git
cd voxpulse-analyzer

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
```

Open **`http://localhost:5173/`** in **Google Chrome** or **Microsoft Edge**, click **Enable Camera & Mic** (or **Try Simulated Demo**), run the **14s Baseline Calibration**, and begin questioning.

<details>
<summary>📄 Example Exported JSON Report Snippet</summary>

```json
{
  "mode": "bluff",
  "sensorMode": "live-sensors",
  "baseline": {
    "meanBpm": 74,
    "meanPitchHz": 148,
    "meanJitterPct": 1.35,
    "meanShimmerPct": 3.7,
    "meanMicroTremor": 14
  },
  "summary": {
    "questionsCount": 4,
    "averageStressIndex": 54,
    "peakStressIndex": 82
  }
}
```

</details>

---

## 🛠️ Build & Typecheck

```bash
npm run build
```

Runs `tsc --noEmit && vite build` to output an optimized static bundle in `dist/`.

---

## ☁️ Deploy on Render (1-Click Blueprint or Static Site)

Because **VoxPulse** uses Camera (`getUserMedia`), Microphone (Web Audio), and Web Bluetooth, deploying to **Render** automatically provides **HTTPS**, enabling full sensor access on both desktop and mobile browsers.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Naina137/voxpulse-analyzer)

### Manual Render Static Site Settings
1. Go to **Render Dashboard → New → Static Site** (or **New → Blueprint** using [`render.yaml`](./render.yaml)).
2. Connect repository **`Naina137/voxpulse-analyzer`** (`main` branch).
3. Set:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Publish Directory:** `dist`
4. Click **Create Static Site** — your live HTTPS app will be ready in ~1–2 minutes!

---

## 👩‍💻 Author

<table border="0">
  <tr>
    <td width="130" align="center" valign="top">
      <img src="https://github.com/Naina137.png" width="110" style="border-radius: 50%; border: 3px solid #22d3ee;" alt="Naina Kumari" />
    </td>
    <td>
      <h3 style="margin-top:0; color:#22d3ee;">Naina Kumari</h3>
      <p><em>AI Systems Developer • Computer Vision & Acoustic Signal Processing</em></p>
      <p>
        Building real-time, privacy-first web and edge-AI applications combining acoustic DSP, optical rPPG biometrics, and interactive data visualization.
      </p>
      <p>
        <a href="https://www.linkedin.com/in/naina-kumari-06373132b">
          <img src="https://img.shields.io/badge/LinkedIn-Naina_Kumari-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" />
        </a>
        &nbsp;
        <a href="https://github.com/Naina137">
          <img src="https://img.shields.io/badge/GitHub-Naina137-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" />
        </a>
        &nbsp;
        <a href="mailto:nainaguptaias407@gmail.com">
          <img src="https://img.shields.io/badge/Email-nainaguptaias407@gmail.com-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Email" />
        </a>
      </p>
    </td>
  </tr>
</table>

