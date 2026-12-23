export type NavTab = 'chat' | 'images' | 'videos' | 'history' | 'settings';

export type LanguageMode = 'auto' | 'en' | 'hi';

export type MessageLanguage = 'en' | 'hi';

export type CoreState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type CoreMotion = 'standard' | 'subtle' | 'reduced';

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: MessageLanguage;
  timestamp: number;
  isPreview?: boolean;
  model?: string;
  sources?: SourceCitation[];
  suggestedTab?: Exclude<NavTab, 'chat' | 'history'>;
}

export interface ChatApiError {
  message: string;
  code?: string;
  retryable: boolean;
  retryText?: string;
}

export interface ApiHealthStatus {
  checked: boolean;
  geminiConfigured: boolean;
  model: string;
}

export interface ChatSession {
  id: string;
  title: string;
  language: MessageLanguage;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface MediaRequestItem {
  id: string;
  kind: 'image' | 'video';
  prompt: string;
  language: MessageLanguage;
  aspectRatio: string;
  styleOrMotion: string;
  duration?: string;
  createdAt: number;
  status: 'awaiting_api';
}

export type VisualMotif = 'orbit' | 'horizon' | 'grid' | 'waves' | 'stars' | 'pulse';

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  title: string;
  caption: string;
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:3';
  style: string;
  palette: [string, string, string];
  svg: string;
  createdAt: number;
}

export interface StoryboardScene {
  heading: string;
  caption: string;
  visualMotif: VisualMotif;
  durationSec: number;
}

export interface GeneratedVideoItem {
  id: string;
  prompt: string;
  title: string;
  summary: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  style?: string;
  motionStyle: string;
  palette: {
    bg: string;
    primary: string;
    secondary: string;
    text: string;
  };
  scenes: StoryboardScene[];
  createdAt: number;
}

export type VoiceProfileId = 'jarvis';

export interface JarvisSettings {
  languageMode: LanguageMode;
  autoSpeak: boolean;
  speechRate: number;
  speechPitch: number;
  voiceProfile: VoiceProfileId;
  recognitionLocale: 'hi-IN' | 'en-IN' | 'en-US';
  coreMotion: CoreMotion;
}
