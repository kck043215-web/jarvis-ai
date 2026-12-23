import type { MessageLanguage, VoiceProfileId } from '../types/jarvis';

export interface VoiceProfile {
  id: VoiceProfileId;
  name: string;
  gender: 'male';
  genderLabel: string;
  styleTag: string;
  pitchOffset: number;
  rateOffset: number;
  sampleEn: string;
  sampleHi: string;
}

/**
 * Single signature JARVIS voice inspired by the calm, articulate British butler tone.
 * Uses free built-in browser voices with deep, composed pitch/rate tuning.
 */
export const JARVIS_VOICE_PROFILE: VoiceProfile = {
  id: 'jarvis',
  name: 'JARVIS',
  gender: 'male',
  genderLabel: 'Male',
  styleTag: 'Calm British butler tone',
  pitchOffset: -0.22,
  rateOffset: -0.06,
  sampleEn: 'At your service, sir. All systems are online and ready.',
  sampleHi: 'जी बिल्कुल, मैं तैयार हूँ। बताइए आज मैं आपकी क्या सहायता कर सकता हूँ?',
};

export const VOICE_PROFILES: VoiceProfile[] = [JARVIS_VOICE_PROFILE];

export const DEFAULT_VOICE_PROFILE_ID: VoiceProfileId = 'jarvis';

const BRITISH_MALE_HINTS = [
  'google uk english male',
  'daniel',
  'oliver',
  'arthur',
  'george',
  'alfie',
  'ryan',
  'libby', // will be penalized by female check below
  'en-gb',
];

const MALE_HINTS = [
  'male',
  'man',
  'daniel',
  'oliver',
  'arthur',
  'george',
  'rishi',
  'madhur',
  'prabhat',
  'david',
  'mark',
  'alex',
  'fred',
  'thomas',
  'james',
  'arjun',
  'rohan',
  'aaron',
  'gordon',
  'google uk english male',
];

const FEMALE_HINTS = [
  'female',
  'woman',
  'zira',
  'samantha',
  'veena',
  'lekha',
  'swara',
  'aditi',
  'kajal',
  'priya',
  'heera',
  'neerja',
  'karen',
  'moira',
  'tessa',
  'susan',
  'victoria',
  'fiona',
  'libby',
  'sonia',
  'hazel',
  'aria',
  'google uk english female',
];

export function getVoiceProfile(_id?: string | null): VoiceProfile {
  return JARVIS_VOICE_PROFILE;
}

export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI?: string;
}

function detectVoiceGender(name: string): 'female' | 'male' | 'unknown' {
  const lower = name.toLowerCase();
  if (FEMALE_HINTS.some((hint) => lower.includes(hint))) return 'female';
  if (MALE_HINTS.some((hint) => lower.includes(hint))) return 'male';
  return 'unknown';
}

function scoreJarvisVoice(voice: VoiceLike, language: MessageLanguage): number {
  const nameLower = voice.name.toLowerCase();
  const langLower = voice.lang.toLowerCase();
  const gender = detectVoiceGender(voice.name);

  let score = 0;

  if (language === 'hi') {
    if (langLower === 'hi-in') score += 40;
    else if (langLower.startsWith('hi')) score += 28;
    else if (langLower === 'en-in') score += 14;
    else if (langLower === 'en-gb') score += 10;
  } else {
    // Prefer refined British English male voices for classic JARVIS poise
    if (nameLower.includes('google uk english male')) score += 90;
    else if (
      langLower.startsWith('en-gb') ||
      BRITISH_MALE_HINTS.some((h) => h !== 'libby' && nameLower.includes(h))
    ) {
      score += 55;
    } else if (langLower === 'en-in') {
      score += 30;
    } else if (langLower.startsWith('en')) {
      score += 20;
    }
  }

  if (gender === 'male') score += 45;
  else if (gender === 'unknown') score += 6;
  else score -= 35;

  return score;
}

/**
 * Always selects the closest calm, articulate male voice for JARVIS
 * (British English male for English; deep male Hindi voice for Hindi).
 */
export function selectVoiceForProfile<T extends VoiceLike>(
  voices: T[],
  _profileId: VoiceProfileId,
  language: MessageLanguage
): T | undefined {
  if (!Array.isArray(voices) || voices.length === 0) return undefined;

  return [...voices]
    .map((voice, index) => ({
      voice,
      index,
      score: scoreJarvisVoice(voice, language),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)[0]?.voice;
}

export function getEffectiveSpeechParams(
  _profileId: VoiceProfileId,
  baseRate: number,
  basePitch: number
): { rate: number; pitch: number } {
  const rate = Math.min(
    1.6,
    Math.max(0.6, Number((baseRate + JARVIS_VOICE_PROFILE.rateOffset).toFixed(2)))
  );
  const pitch = Math.min(
    1.8,
    Math.max(0.6, Number((basePitch + JARVIS_VOICE_PROFILE.pitchOffset).toFixed(2)))
  );
  return { rate, pitch };
}

export function sanitizeTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
