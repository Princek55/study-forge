import { describe, expect, it } from 'vitest';
import {
  chunkSpeechText,
  classifyVoiceGender,
  prepareTextForSpeech,
  resolveVoiceSelection,
  type VoiceLike,
} from '../src/services/voiceService';

const SAMPLE_VOICES: VoiceLike[] = [
  {
    name: 'Google UK English Female',
    lang: 'en-GB',
    voiceURI: 'Google UK English Female',
    localService: false,
  },
  {
    name: 'Google UK English Male',
    lang: 'en-GB',
    voiceURI: 'Google UK English Male',
    localService: false,
  },
  {
    name: 'Microsoft Zira - English (United States)',
    lang: 'en-US',
    voiceURI: 'zira-us',
    localService: true,
  },
  {
    name: 'Microsoft David - English (United States)',
    lang: 'en-US',
    voiceURI: 'david-us',
    localService: true,
  },
  {
    name: 'Microsoft Aria Online (Natural) - English (United States)',
    lang: 'en-US',
    voiceURI: 'aria-natural-us',
    localService: false,
  },
  {
    name: 'en-us-x-tpd-local',
    lang: 'en-US',
    voiceURI: 'en-us-x-tpd-local',
    localService: true,
  },
  {
    name: 'en-us-x-sfg-local',
    lang: 'en-US',
    voiceURI: 'en-us-x-sfg-local',
    localService: true,
  },
  {
    name: 'eSpeak compact female',
    lang: 'en-US',
    voiceURI: 'espeak-f',
    localService: true,
  },
];

describe('voiceService', () => {
  it('classifies male and female voices without substring collision', () => {
    expect(classifyVoiceGender(SAMPLE_VOICES[0])).toBe('female');
    expect(classifyVoiceGender(SAMPLE_VOICES[1])).toBe('male');
    expect(classifyVoiceGender(SAMPLE_VOICES[4])).toBe('female');
    expect(classifyVoiceGender(SAMPLE_VOICES[5])).toBe('male');
    expect(classifyVoiceGender(SAMPLE_VOICES[6])).toBe('female');
    expect(
      classifyVoiceGender({ name: 'Generic Synthesizer', lang: 'en-US', voiceURI: 'gen-1' })
    ).toBe('unknown');
  });

  it('selects natural female voice when female is requested and ranks above legacy voices', () => {
    const res = resolveVoiceSelection(SAMPLE_VOICES, 'female', null, 'en-US');
    expect(res.status).toBe('matched');
    expect(res.selectedVoice?.voiceURI).toBe('aria-natural-us');
    expect(res.matchingVoices.every((v) => classifyVoiceGender(v) === 'female')).toBe(true);
  });

  it('selects male voice when male is requested and respects preferred voice URI', () => {
    const res = resolveVoiceSelection(SAMPLE_VOICES, 'male', 'en-us-x-tpd-local', 'en-US');
    expect(res.status).toBe('matched');
    expect(res.selectedVoice?.voiceURI).toBe('en-us-x-tpd-local');
    expect(res.matchingVoices.every((v) => classifyVoiceGender(v) === 'male')).toBe(true);
  });

  it('does NOT silently fall back to opposite gender when requested gender is unavailable', () => {
    const onlyMale: VoiceLike[] = [
      { name: 'Microsoft David', lang: 'en-US', voiceURI: 'david', localService: true },
    ];
    const femaleAttempt = resolveVoiceSelection(onlyMale, 'female', null, 'en-US');
    expect(femaleAttempt.status).toBe('unavailable');
    expect(femaleAttempt.selectedVoice).toBeNull();
    expect(femaleAttempt.message).toMatch(/No female voice/i);

    const onlyFemale: VoiceLike[] = [
      { name: 'Microsoft Zira', lang: 'en-US', voiceURI: 'zira', localService: true },
    ];
    const maleAttempt = resolveVoiceSelection(onlyFemale, 'male', null, 'en-US');
    expect(maleAttempt.status).toBe('unavailable');
    expect(maleAttempt.selectedVoice).toBeNull();
    expect(maleAttempt.message).toMatch(/No male voice/i);
  });

  it('prepares markdown text cleanly and chunks long replies at sentence boundaries', () => {
    const cleaned = prepareTextForSpeech(
      '### Title\nHere is **bold** text and [a link](https://example.com) with ```js\nconst x=1;\n```!'
    );
    expect(cleaned).not.toContain('###');
    expect(cleaned).not.toContain('https://');
    expect(cleaned).not.toContain('const x=1');
    expect(cleaned).toContain('bold');
    expect(cleaned).toContain('a link');

    const long =
      'First sentence is clear and concise. Second sentence adds helpful context about spaced repetition. Third sentence explains why active recall helps long-term memory.';
    const chunks = chunkSpeechText(long, 85);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 120)).toBe(true);
  });
});
