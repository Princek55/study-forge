export type VoiceGender = 'male' | 'female';

export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService?: boolean;
  default?: boolean;
}

export interface VoiceSelectionResult<T extends VoiceLike = VoiceLike> {
  status: 'matched' | 'unavailable';
  selectedVoice: T | null;
  matchingVoices: T[];
  message: string | null;
}

const FEMALE_TOKENS = [
  'female',
  'woman',
  'girl',
  'zira',
  'aria',
  'jenny',
  'ava',
  'emma',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'fiona',
  'veena',
  'sonia',
  'libby',
  'natasha',
  'neerja',
  'heera',
  'kalpana',
  'aditi',
  'raveena',
  'salli',
  'joanna',
  'kendra',
  'kimberly',
  'ivy',
  'amy',
  'nicole',
  'susan',
  'catherine',
  'hazel',
  'linda',
  'helen',
  'martha',
  'sarah',
  'clara',
  'mei-jia',
  'serena',
  'allison',
  'kate',
  'siri female',
  'google uk english female',
  'google us english',
  // Verified Google Android TTS female voice identifiers
  'en-us-x-sfg',
  'en-us-x-tpf',
  'en-us-x-iob',
  'en-us-x-iog',
  'en-us-x-tpc',
  'en-gb-x-gba',
  'en-gb-x-rjs',
  'en-gb-x-fis',
  'en-in-x-ena',
  'en-in-x-enc',
  'en-au-x-afa',
  'en-au-x-afh',
  'hi-in-x-hia',
  'hi-in-x-hic',
];

const MALE_TOKENS = [
  'male',
  'man',
  'boy',
  'david',
  'mark',
  'guy',
  'christopher',
  'eric',
  'andrew',
  'brian',
  'ryan',
  'alex',
  'daniel',
  'fred',
  'oliver',
  'rishi',
  'prabhat',
  'ravi',
  'george',
  'james',
  'matthew',
  'joey',
  'justin',
  'russell',
  'aaron',
  'arthur',
  'liam',
  'thomas',
  'tom',
  'lee',
  'gordon',
  'siri male',
  'google uk english male',
  // Verified Google Android TTS male voice identifiers
  'en-us-x-tpd',
  'en-us-x-iom',
  'en-us-x-iol',
  'en-gb-x-gbb',
  'en-gb-x-gbd',
  'en-in-x-end',
  'en-in-x-ene',
  'en-au-x-afm',
  'en-au-x-afb',
  'hi-in-x-hib',
  'hi-in-x-hid',
];

const NATURAL_QUALITY_TOKENS = [
  'natural',
  'neural',
  'wavenet',
  'studio',
  'enhanced',
  'premium',
  'online',
  'google',
  'siri',
  'microsoft',
];

function normalize(value: string): string {
  return value.toLowerCase().trim();
}

function hasWholeToken(haystack: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
  return pattern.test(haystack);
}

/**
 * Classifies a speech synthesis voice as male, female, or unknown.
 * Checks explicit male markers first to avoid substring collision ("male" in "female").
 */
export function classifyVoiceGender(voice: VoiceLike): VoiceGender | 'unknown' {
  const combined = `${normalize(voice.name)} ${normalize(voice.voiceURI)}`;

  // Explicit "female" must be checked before generic "male"
  if (combined.includes('female')) return 'female';
  if (hasWholeToken(combined, 'male')) return 'male';

  for (const token of MALE_TOKENS) {
    if (token === 'male') continue;
    if (token.includes('-x-')) {
      if (combined.includes(token)) return 'male';
    } else if (hasWholeToken(combined, token)) {
      return 'male';
    }
  }

  for (const token of FEMALE_TOKENS) {
    if (token === 'female') continue;
    if (token.includes('-x-')) {
      if (combined.includes(token)) return 'female';
    } else if (hasWholeToken(combined, token)) {
      return 'female';
    }
  }

  return 'unknown';
}

function scoreVoiceNaturalness(voice: VoiceLike, targetLang: string): number {
  const name = normalize(voice.name);
  const uri = normalize(voice.voiceURI);
  const lang = normalize(voice.lang);
  const target = normalize(targetLang);
  const targetBase = target.split('-')[0];

  let score = 0;

  // Language match priority
  if (lang === target) score += 60;
  else if (lang.startsWith(`${targetBase}-`) || lang === targetBase) score += 42;
  else if (lang.startsWith('en-')) score += 20;
  else score -= 30;

  // Prefer natural / neural / enhanced human-like voices
  for (let i = 0; i < NATURAL_QUALITY_TOKENS.length; i += 1) {
    const kw = NATURAL_QUALITY_TOKENS[i];
    if (name.includes(kw) || uri.includes(kw)) {
      score += 30 - Math.min(i * 2, 18);
    }
  }

  // Slight preference for compact/legacy markers to be ranked lower
  if (name.includes('compact') || name.includes('espeak') || name.includes('novelty')) {
    score -= 40;
  }

  // Prefer local voices slightly when offline or tied on quality
  if (voice.localService) score += 5;

  return score;
}

/**
 * Resolves the best available voice strictly matching the requested gender.
 * Never silently switches to an opposite-gender or unclassified voice.
 */
export function resolveVoiceSelection<T extends VoiceLike>(
  voices: T[],
  gender: VoiceGender,
  preferredVoiceUri?: string | null,
  targetLang = 'en-US'
): VoiceSelectionResult<T> {
  if (!voices || voices.length === 0) {
    return {
      status: 'unavailable',
      selectedVoice: null,
      matchingVoices: [],
      message: `No text-to-speech voices are available on this device right now. Check your device's Speech / Text-to-Speech settings.`,
    };
  }

  const targetBase = normalize(targetLang).split('-')[0];
  const classifiedMatches = voices.filter((v) => classifyVoiceGender(v) === gender);

  // Prefer voices in the requested language family, otherwise keep all English/matching-gender voices
  const langPreferred = classifiedMatches.filter((v) => {
    const l = normalize(v.lang);
    return l.startsWith(`${targetBase}-`) || l === targetBase || l.startsWith('en');
  });

  const pool = langPreferred.length > 0 ? langPreferred : classifiedMatches;

  if (pool.length === 0) {
    const label = gender === 'female' ? 'female' : 'male';
    return {
      status: 'unavailable',
      selectedVoice: null,
      matchingVoices: [],
      message: `No ${label} voice is installed on this device. Open your device Text-to-Speech settings to download a natural ${label} voice.`,
    };
  }

  const sorted = [...pool].sort(
    (a, b) => scoreVoiceNaturalness(b, targetLang) - scoreVoiceNaturalness(a, targetLang)
  );

  const chosenByPref = preferredVoiceUri
    ? sorted.find((v) => v.voiceURI === preferredVoiceUri)
    : undefined;

  return {
    status: 'matched',
    selectedVoice: chosenByPref ?? sorted[0],
    matchingVoices: sorted,
    message: null,
  };
}

/**
 * Cleans markdown, code blocks, and extra symbols so AI responses read naturally aloud.
 */
export function prepareTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[#*_>~|]+/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits long speech text at natural sentence boundaries so Android TTS never cuts off early.
 */
export function chunkSpeechText(text: string, maxChunkLength = 220): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) ?? [clean];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (current && current.length + trimmed.length + 1 > maxChunkLength) {
      chunks.push(current.trim());
      current = trimmed;
    } else {
      current = current ? `${current} ${trimmed}` : trimmed;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

export function getVoicePreviewSample(gender: VoiceGender): string {
  return gender === 'female'
    ? "Hi there! I'm your StudyForge assistant. Whenever you're ready, we can review your notes, plan your study session, or break down a tricky concept together."
    : "Hey! I'm your StudyForge study companion. I'm here to help you stay focused, understand tough topics clearly, and prepare with confidence.";
}
