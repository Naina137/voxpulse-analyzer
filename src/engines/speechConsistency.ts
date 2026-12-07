const HEDGING_TERMS = [
  'maybe',
  'probably',
  'perhaps',
  'sort of',
  'kind of',
  'i guess',
  'not sure',
  'umm',
  'uhh',
  'shayad',
  'matlab',
  'pata nahi',
  'yaad nahi',
  'lagta hai',
  'almost',
  'basically',
];

const OATH_EMPHASIS_TERMS = [
  'honestly',
  'to be honest',
  'believe me',
  'trust me',
  'i swear',
  'literally',
  'kasam se',
  'sach bol',
  'sach bata',
  'vakeel',
  'promise',
  '100 percent',
  'pakka',
];

export interface TranscriptUpdate {
  transcript: string;
  hedgingWords: string[];
  oathWords: string[];
  supported: boolean;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

/**
 * Live speech-to-text tracker for hedging / uncertainty words
 * and unprompted oath / over-emphasis markers (English + Hinglish).
 */
export class SpeechTranscriptTracker {
  private recognition: SpeechRecognitionLike | null = null;
  private active = false;
  private finalTranscript = '';
  private listener: (update: TranscriptUpdate) => void;
  public readonly supported: boolean;

  constructor(listener: (update: TranscriptUpdate) => void) {
    this.listener = listener;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    this.supported = Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }

  public start(): void {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    this.stop();
    this.finalTranscript = '';
    this.active = true;

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-IN';

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          this.finalTranscript = `${this.finalTranscript} ${text}`.trim();
        } else {
          interim = `${interim} ${text}`.trim();
        }
      }
      const full = `${this.finalTranscript} ${interim}`.trim();
      this.listener({
        transcript: full,
        hedgingWords: extractMatchingTerms(full, HEDGING_TERMS),
        oathWords: extractMatchingTerms(full, OATH_EMPHASIS_TERMS),
        supported: true,
      });
    };

    rec.onerror = () => {
      // Non-fatal
    };

    rec.onend = () => {
      if (this.active) {
        try {
          rec.start();
        } catch {
          // Ignore restart race
        }
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      // Ignore start permission race
    }
  }

  public resetTranscript(): void {
    this.finalTranscript = '';
    this.listener({
      transcript: '',
      hedgingWords: [],
      oathWords: [],
      supported: this.supported,
    });
  }

  public stop(): void {
    this.active = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors
      }
      this.recognition = null;
    }
  }
}

export function extractHedgingTerms(text: string): string[] {
  return extractMatchingTerms(text, HEDGING_TERMS);
}

export function extractOathTerms(text: string): string[] {
  return extractMatchingTerms(text, OATH_EMPHASIS_TERMS);
}

function extractMatchingTerms(text: string, dictionary: string[]): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const term of dictionary) {
    if (lower.includes(term)) {
      found.push(term);
    }
  }
  return found;
}
