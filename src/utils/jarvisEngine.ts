import type {
  ChatMessage,
  ChatSession,
  JarvisSettings,
  LanguageMode,
  MediaRequestItem,
  MessageLanguage,
  NavTab,
  VoiceProfileId,
} from '../types/jarvis';

export const DEFAULT_SETTINGS: JarvisSettings = {
  languageMode: 'auto',
  autoSpeak: false,
  speechRate: 1.0,
  speechPitch: 1.0,
  voiceProfile: 'jarvis',
  recognitionLocale: 'en-IN',
  coreMotion: 'standard',
};

const HINGLISH_MARKERS = [
  'kya',
  'kaise',
  'kaisa',
  'namaste',
  'shukriya',
  'dhanyavaad',
  'dhanyavad',
  'madad',
  'batao',
  'banao',
  'banana',
  'karo',
  'karein',
  'aap',
  'mera',
  'meri',
  'mujhe',
  'hindi',
  'tasveer',
  'photo',
  'video',
  'kaam',
  'samay',
  'waqt',
  'tum',
  'main',
  'hai',
  'hain',
  'nahi',
  'haan',
];

export function detectLanguage(text: string): MessageLanguage {
  const trimmed = text.trim();
  if (!trimmed) return 'en';

  // Devanagari Unicode block detection (U+0900–U+097F)
  if (/[\u0900-\u097F]/.test(trimmed)) {
    return 'hi';
  }

  const words = trimmed
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return 'en';

  let markerHits = 0;
  for (const word of words) {
    if (HINGLISH_MARKERS.includes(word)) {
      markerHits += 1;
    }
  }

  // Trigger Hindi response when strong Hinglish markers appear
  if (markerHits >= 2) return 'hi';
  if (markerHits === 1 && words.length <= 4) return 'hi';

  return 'en';
}

export function resolveReplyLanguage(
  userText: string,
  languageMode: LanguageMode
): MessageLanguage {
  if (languageMode === 'hi') return 'hi';
  if (languageMode === 'en') return 'en';
  return detectLanguage(userText);
}

export interface PreviewReply {
  text: string;
  language: MessageLanguage;
  suggestedTab?: Exclude<NavTab, 'chat' | 'history'>;
}

export function generatePreviewReply(
  userText: string,
  languageMode: LanguageMode
): PreviewReply {
  const language = resolveReplyLanguage(userText, languageMode);
  const lower = userText.toLowerCase();

  const wantsImage =
    /\b(image|picture|photo|draw|generate\s+art|poster|logo)\b/.test(lower) ||
    /(तस्वीर|इमेज|चित्र|फोटो|बनाओ)/.test(userText);

  const wantsVideo =
    /\b(video|clip|animation|reel|movie|motion)\b/.test(lower) ||
    /(वीडियो|एनिमेशन|क्लिप)/.test(userText);

  const wantsTime =
    /\b(time|clock|date|today|day)\b/.test(lower) ||
    /(समय|टाइम|तारीख|आज|दिन)/.test(userText);

  const wantsGreeting =
    /\b(hi|hello|hey|good morning|good evening|namaste|namaskar)\b/.test(lower) ||
    /(नमस्ते|नमस्कार|हैलो|सुप्रभात)/.test(userText);

  const wantsCapabilities =
    /\b(what can you do|help|capabilities|features|who are you)\b/.test(lower) ||
    /(क्या कर सकते|मदद|कौन हो|फीचर्स)/.test(userText);

  const wantsSettings =
    /\b(setting|voice|language|speed|pitch|theme|motion)\b/.test(lower) ||
    /(सेटिंग|आवाज़|आवाज|भाषा|गति)/.test(userText);

  if (wantsImage) {
    return {
      language,
      suggestedTab: 'images',
      text:
        language === 'hi'
          ? 'इमेज जनरेशन के लिए लाइव AI API इंटीग्रेशन अभी कनेक्ट नहीं है। आप Images सेक्शन में अपना प्रॉम्प्ट और स्टाइल पहले से तैयार करके सेव कर सकते हैं। (यह केवल फ्रंटएंड प्रीव्यू संदेश है।)'
          : 'Image generation requires a connected AI API backend, which is not linked in this frontend preview yet. You can draft and queue your prompt in the Images section anytime.',
    };
  }

  if (wantsVideo) {
    return {
      language,
      suggestedTab: 'videos',
      text:
        language === 'hi'
          ? 'वीडियो जनरेशन के लिए लाइव AI API इंटीग्रेशन आवश्यक है। अभी कोई नकली वीडियो जनरेट नहीं किया जाता। आप Videos सेक्शन में अपना वीडियो कॉन्सेप्ट सेव कर सकते हैं।'
          : 'Video generation requires a connected AI API backend, so no fake clip is generated here. You can prepare your scene prompt, ratio, and duration in the Videos section.',
    };
  }

  if (wantsTime) {
    const now = new Date();
    const formatted = now.toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'long',
    });
    return {
      language,
      text:
        language === 'hi'
          ? `आपके डिवाइस के अनुसार अभी ${formatted} हैं। सामान्य लाइव AI सवालों के जवाब के लिए बाद में API कनेक्ट किया जा सकता है।`
          : `According to your device clock, it is ${formatted}. Live conversational AI responses will activate once a backend API is connected.`,
    };
  }

  if (wantsSettings) {
    return {
      language,
      suggestedTab: 'settings',
      text:
        language === 'hi'
          ? 'आप Settings सेक्शन में भाषा (हिन्दी / English / Auto), आवाज़ की गति, पिच, ऑटो-स्पीक और कोर एनिमेशन बदल सकते हैं।'
          : 'You can customize your preferred language (Auto, English, or Hindi), speech rate, pitch, auto-speak playback, and core motion intensity in Settings.',
    };
  }

  if (wantsCapabilities) {
    return {
      language,
      text:
        language === 'hi'
          ? 'मैं JARVIS हूँ, आपका हिंदी और अंग्रेज़ी असिस्टेंट इंटरफ़ेस। अभी आप टेक्स्ट चैट प्रीव्यू, माइक से वॉइस इनपुट, ब्राउज़र वॉइस रिस्पॉन्स (TTS), चैट हिस्ट्री और सेटिंग्स का उपयोग कर सकते हैं। लाइव AI चैट, इमेज और वीडियो जनरेशन API कनेक्ट होने पर सक्रिय होंगे।'
          : 'I am JARVIS, your bilingual Hindi and English assistant interface. Right now you can use voice input via your microphone, browser speech playback, local chat history, and settings. Live AI chat, image generation, and video generation are clearly marked placeholders ready for API integration.',
    };
  }

  if (wantsGreeting) {
    return {
      language,
      text:
        language === 'hi'
          ? 'नमस्ते, मैं JARVIS हूँ। आपकी सेवा में तैयार हूँ। यह अभी फ्रंटएंड प्रीव्यू मोड है—आप हिंदी या अंग्रेज़ी में लिखकर या माइक बटन दबाकर इंटरफ़ेस आज़मा सकते हैं।'
          : 'Hello, I am JARVIS and ready to assist. This app is currently running in frontend preview mode—try typing or using the microphone in English or Hindi.',
    };
  }

  return {
    language,
    text:
      language === 'hi'
        ? `मैंने आपका संदेश प्राप्त किया: "${userText.trim()}"। लाइव AI जवाब देने के लिए इस ऐप में अभी API इंटीग्रेशन जोड़ा जाना बाकी है। तब तक आप माइक, वॉइस प्लेबैक और चैट हिस्ट्री का उपयोग कर सकते हैं।`
        : `I received your message: "${userText.trim()}". Generating live AI responses requires connecting a backend API, which is intentionally left as a placeholder in this frontend build.`,
  };
}

export function createSessionTitle(firstPrompt: string): string {
  const cleaned = firstPrompt.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'New conversation';
  return cleaned.length > 42 ? `${cleaned.slice(0, 42).trim()}…` : cleaned;
}

export function createMessageId(prefix = 'msg'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createSession(
  initialLanguage: MessageLanguage = 'en',
  title = 'New conversation'
): ChatSession {
  const now = Date.now();
  return {
    id: createMessageId('session'),
    title,
    language: initialLanguage,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function appendMessagesToSession(
  session: ChatSession,
  messages: ChatMessage[]
): ChatSession {
  if (messages.length === 0) return session;
  const combined = [...session.messages, ...messages];
  const firstUser = combined.find((m) => m.role === 'user');
  const latest = messages[messages.length - 1];
  return {
    ...session,
    title:
      session.messages.length === 0 && firstUser
        ? createSessionTitle(firstUser.content)
        : session.title,
    language: latest.language,
    updatedAt: latest.timestamp,
    messages: combined,
  };
}

export function getSessionLanguageLabel(session: ChatSession): 'English' | 'हिन्दी' | 'Bilingual' {
  if (session.messages.length === 0) {
    return session.language === 'hi' ? 'हिन्दी' : 'English';
  }
  const hasEn = session.messages.some((m) => m.language === 'en');
  const hasHi = session.messages.some((m) => m.language === 'hi');
  if (hasEn && hasHi) return 'Bilingual';
  return hasHi ? 'हिन्दी' : 'English';
}

export function filterSessions(
  sessions: ChatSession[],
  query: string,
  langFilter: 'all' | MessageLanguage
): ChatSession[] {
  const normalizedQuery = query.trim().toLowerCase();
  return [...sessions]
    .filter((session) => {
      if (langFilter !== 'all') {
        const matchesLang =
          session.language === langFilter ||
          session.messages.some((m) => m.language === langFilter);
        if (!matchesLang) return false;
      }
      if (!normalizedQuery) return true;
      if (session.title.toLowerCase().includes(normalizedQuery)) return true;
      return session.messages.some((m) =>
        m.content.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function validateMediaPrompt(prompt: string): {
  valid: boolean;
  error?: string;
} {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please enter a prompt describing what you want to create.',
    };
  }
  if (trimmed.length < 6) {
    return {
      valid: false,
      error: 'Prompt should be at least 6 characters long.',
    };
  }
  if (trimmed.length > 500) {
    return {
      valid: false,
      error: 'Prompt must be 500 characters or fewer.',
    };
  }
  return { valid: true };
}

export function createMediaRequest(
  kind: 'image' | 'video',
  prompt: string,
  options: {
    aspectRatio: string;
    styleOrMotion: string;
    duration?: string;
  }
): MediaRequestItem {
  const cleanPrompt = prompt.trim();
  return {
    id: createMessageId(kind),
    kind,
    prompt: cleanPrompt,
    language: detectLanguage(cleanPrompt),
    aspectRatio: options.aspectRatio,
    styleOrMotion: options.styleOrMotion,
    duration: options.duration,
    createdAt: Date.now(),
    status: 'awaiting_api',
  };
}

export function normalizeSettings(
  raw: Partial<JarvisSettings> | null | undefined
): JarvisSettings {
  const candidate = raw ?? {};
  const languageMode: LanguageMode =
    candidate.languageMode === 'en' ||
    candidate.languageMode === 'hi' ||
    candidate.languageMode === 'auto'
      ? candidate.languageMode
      : DEFAULT_SETTINGS.languageMode;

  const recognitionLocale: JarvisSettings['recognitionLocale'] =
    candidate.recognitionLocale === 'hi-IN' ||
    candidate.recognitionLocale === 'en-IN' ||
    candidate.recognitionLocale === 'en-US'
      ? candidate.recognitionLocale
      : DEFAULT_SETTINGS.recognitionLocale;

  const coreMotion: JarvisSettings['coreMotion'] =
    candidate.coreMotion === 'standard' ||
    candidate.coreMotion === 'subtle' ||
    candidate.coreMotion === 'reduced'
      ? candidate.coreMotion
      : DEFAULT_SETTINGS.coreMotion;

  const speechRate =
    typeof candidate.speechRate === 'number' && Number.isFinite(candidate.speechRate)
      ? Math.min(1.6, Math.max(0.6, Number(candidate.speechRate.toFixed(1))))
      : DEFAULT_SETTINGS.speechRate;

  const speechPitch =
    typeof candidate.speechPitch === 'number' && Number.isFinite(candidate.speechPitch)
      ? Math.min(1.5, Math.max(0.6, Number(candidate.speechPitch.toFixed(1))))
      : DEFAULT_SETTINGS.speechPitch;

  const voiceProfile: VoiceProfileId = 'jarvis';

  return {
    languageMode,
    autoSpeak: typeof candidate.autoSpeak === 'boolean' ? candidate.autoSpeak : DEFAULT_SETTINGS.autoSpeak,
    speechRate,
    speechPitch,
    voiceProfile,
    recognitionLocale,
    coreMotion,
  };
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

const SAMPLE_NOW = Date.now();

export const SEED_SESSIONS: ChatSession[] = [
  {
    id: 'seed_en_welcome',
    title: 'Welcome & capabilities overview',
    language: 'en',
    createdAt: SAMPLE_NOW - 1000 * 60 * 48,
    updatedAt: SAMPLE_NOW - 1000 * 60 * 42,
    messages: [
      {
        id: 'seed_en_1',
        role: 'user',
        content: 'Hello JARVIS, what can you do?',
        language: 'en',
        timestamp: SAMPLE_NOW - 1000 * 60 * 48,
      },
      {
        id: 'seed_en_2',
        role: 'assistant',
        content:
          'I am JARVIS, your bilingual Hindi, Hinglish, and English assistant powered by Gemini. You can chat with context memory, use voice input and speech playback, create free vector images and animated storyboard videos from a shared pool of 50 daily credits (1 credit each), and review history anytime. Daily credits reset automatically at 12:00 AM.',
        language: 'en',
        timestamp: SAMPLE_NOW - 1000 * 60 * 42,
        isPreview: true,
      },
    ],
  },
  {
    id: 'seed_hi_intro',
    title: 'हिन्दी में परिचय और वॉइस गाइड',
    language: 'hi',
    createdAt: SAMPLE_NOW - 1000 * 60 * 180,
    updatedAt: SAMPLE_NOW - 1000 * 60 * 175,
    messages: [
      {
        id: 'seed_hi_1',
        role: 'user',
        content: 'नमस्ते जार्विस, क्या आप हिंदी में बात कर सकते हैं?',
        language: 'hi',
        timestamp: SAMPLE_NOW - 1000 * 60 * 180,
      },
      {
        id: 'seed_hi_2',
        role: 'assistant',
        content:
          'नमस्ते, मैं JARVIS हूँ। जी हाँ, मैं Gemini AI से जुड़ा हूँ और हिंदी, Hinglish व अंग्रेज़ी में स्वाभाविक बातचीत कर सकता हूँ। आप माइक से बोल सकते हैं, स्पीकर से जवाब सुन सकते हैं, और रोज़ाना 50 शेयर किए गए मुफ्त क्रेडिट्स (1 क्रेडिट प्रति इमेज या वीडियो) से वेक्टर इमेज व स्टोरीबोर्ड वीडियो बना सकते हैं—क्रेडिट्स हर दिन रात 12 बजे रीसेट होते हैं।',
        language: 'hi',
        timestamp: SAMPLE_NOW - 1000 * 60 * 175,
        isPreview: true,
      },
    ],
  },
];
