import { useState } from 'react';
import { Download, RotateCcw, Square, Trash2, Volume2 } from 'lucide-react';
import type {
  ApiHealthStatus,
  CoreMotion,
  JarvisSettings,
  LanguageMode,
  MessageLanguage,
  VoiceProfileId,
} from '../types/jarvis';
import { JARVIS_VOICE_PROFILE } from '../utils/voiceProfiles';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsViewProps {
  settings: JarvisSettings;
  apiHealth: ApiHealthStatus;
  isSpeechSupported: boolean;
  isTtsSupported: boolean;
  isSpeaking: boolean;
  onUpdateSettings: (patch: Partial<JarvisSettings>) => void;
  onTestVoice: (text: string, lang: MessageLanguage, overrideProfile?: VoiceProfileId) => void;
  onStopVoice: () => void;
  onExportData: () => void;
  onRestoreSamples: () => void;
  onClearAllData: () => void;
}

const MEDIA_STUDIO_ROWS = [
  {
    name: 'Image Generation',
    status: 'Free Vector SVG/PNG · 1 shared credit',
    detail: 'Layered vector artwork in 9 presets or any custom style, powered by free Gemini text model. Shares 50 daily credits with Videos (resets at 12:00 AM; API quota limits apply).',
  },
  {
    name: 'Video Generation',
    status: 'Free Storyboard .webm · 1 shared credit',
    detail: 'Multi-scene Canvas motion-graphics clips up to 60s (1 min) in any style, exported as .webm. Shares 50 daily credits with Images (resets at 12:00 AM; API quota limits apply).',
  },
];

export function SettingsView({
  settings,
  apiHealth,
  isSpeechSupported,
  isTtsSupported,
  isSpeaking,
  onUpdateSettings,
  onTestVoice,
  onStopVoice,
  onExportData,
  onRestoreSamples,
  onClearAllData,
}: SettingsViewProps) {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMessage(msg);
    window.setTimeout(() => setFeedbackMessage(null), 2600);
  };

  const handleTestVoice = (lang: MessageLanguage) => {
    if (isSpeaking) {
      onStopVoice();
      return;
    }
    const sampleText =
      lang === 'hi'
        ? JARVIS_VOICE_PROFILE.sampleHi
        : JARVIS_VOICE_PROFILE.sampleEn;
    onTestVoice(sampleText, lang, 'jarvis');
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="border-b border-sky-400/15 pb-4">
          <h1 className="font-display text-2xl font-semibold text-[#eef6ff]">
            Settings
          </h1>
          <p className="mt-1 text-sm text-[#98b2d1]">
            Configure Hindi & English preferences, voice playback, core motion, and local data.
          </p>
        </header>

        {feedbackMessage && (
          <div
            role="status"
            className="rounded-xl border border-sky-400/30 bg-sky-400/10 px-4 py-2.5 text-sm text-sky-200"
          >
            {feedbackMessage}
          </div>
        )}

        {/* Language & Speech Input */}
        <section className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5 space-y-5">
          <h2 className="font-display text-base font-semibold text-[#eef6ff]">
            Language & Microphone
          </h2>

          <div>
            <p className="text-sm font-medium text-[#eef6ff]">
              Assistant reply language
            </p>
            <p className="mt-0.5 text-xs text-[#98b2d1]">
              Auto detects Hindi (Devanagari & Hinglish) or English per message.
            </p>
            <div
              className="mt-3 grid grid-cols-3 gap-2"
              role="group"
              aria-label="Assistant reply language"
            >
              {(
                [
                  { value: 'auto', label: 'Auto' },
                  { value: 'en', label: 'English' },
                  { value: 'hi', label: 'हिन्दी' },
                ] as Array<{ value: LanguageMode; label: string }>
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onUpdateSettings({ languageMode: option.value })}
                  className={`min-h-[44px] rounded-xl border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.languageMode === option.value
                      ? 'border-sky-400/60 bg-sky-400/15 text-sky-100'
                      : 'border-sky-400/15 bg-[#060d1c] text-[#98b2d1] hover:text-[#eef6ff]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-sky-400/10">
            <label
              htmlFor="recognition-locale-select"
              className="block text-sm font-medium text-[#eef6ff]"
            >
              Voice input language
            </label>
            <p className="mt-0.5 text-xs text-[#98b2d1]">
              {isSpeechSupported
                ? 'Select the recognition language used when tapping the microphone.'
                : 'Speech recognition is not supported by this browser.'}
            </p>
            <select
              id="recognition-locale-select"
              value={settings.recognitionLocale}
              onChange={(e) =>
                onUpdateSettings({
                  recognitionLocale: e.target
                    .value as JarvisSettings['recognitionLocale'],
                })
              }
              className="mt-3 min-h-[44px] w-full rounded-xl border border-sky-400/20 bg-[#060d1c] px-4 py-2.5 text-sm text-[#eef6ff] focus:border-sky-400/60 focus:outline-none"
            >
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">हिन्दी (भारत)</option>
              <option value="en-US">English (US)</option>
            </select>
          </div>
        </section>

        {/* Voice Response (TTS) */}
        <section className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#eef6ff]">
                Voice Response
              </h2>
              <p className="mt-0.5 text-xs text-[#98b2d1]">
                {isTtsSupported
                  ? 'Uses built-in browser speech synthesis with no external API cost.'
                  : 'Browser speech synthesis is unavailable on this device.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoSpeak}
              aria-label="Automatically speak JARVIS replies"
              onClick={() => onUpdateSettings({ autoSpeak: !settings.autoSpeak })}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                settings.autoSpeak
                  ? 'border-sky-300 bg-[#00b8ff]'
                  : 'border-sky-400/25 bg-[#060d1c]'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  settings.autoSpeak ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 pt-2 border-t border-sky-400/10">
            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="speech-rate-range" className="text-[#eef6ff]">
                  Speech speed
                </label>
                <span className="font-mono tabular-nums text-sky-300 text-xs">
                  {settings.speechRate.toFixed(1)}×
                </span>
              </div>
              <input
                id="speech-rate-range"
                type="range"
                min="0.6"
                max="1.6"
                step="0.1"
                value={settings.speechRate}
                onChange={(e) =>
                  onUpdateSettings({ speechRate: parseFloat(e.target.value) })
                }
                className="mt-3 w-full accent-[#00b8ff] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="speech-pitch-range" className="text-[#eef6ff]">
                  Voice pitch
                </label>
                <span className="font-mono tabular-nums text-sky-300 text-xs">
                  {settings.speechPitch.toFixed(1)}
                </span>
              </div>
              <input
                id="speech-pitch-range"
                type="range"
                min="0.6"
                max="1.5"
                step="0.1"
                value={settings.speechPitch}
                onChange={(e) =>
                  onUpdateSettings({ speechPitch: parseFloat(e.target.value) })
                }
                className="mt-3 w-full accent-[#00b8ff] cursor-pointer"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-sky-400/10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-sky-400/25 bg-[#060d1c] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#eef6ff]">
                  JARVIS Voice Profile
                </p>
                <p className="mt-0.5 text-xs text-[#98b2d1]">
                  Single calm British butler-inspired male voice (auto-selects the best British English or Hindi male voice installed on your device).
                </p>
              </div>
              <span className="text-xs font-medium text-sky-300 shrink-0">
                Single voice · Male
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => handleTestVoice('en')}
              disabled={!isTtsSupported}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-sky-400/25 bg-[#060d1c] px-4 py-2 text-xs font-medium text-[#eef6ff] hover:border-sky-400/50 hover:bg-[#10203d] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSpeaking ? (
                <Square className="w-3.5 h-3.5 fill-current text-sky-300" />
              ) : (
                <Volume2 className="w-4 h-4 text-sky-300" />
              )}
              {isSpeaking ? 'Stop voice' : 'Test English voice'}
            </button>
            <button
              type="button"
              onClick={() => handleTestVoice('hi')}
              disabled={!isTtsSupported}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-sky-400/25 bg-[#060d1c] px-4 py-2 text-xs font-medium text-[#eef6ff] hover:border-sky-400/50 hover:bg-[#10203d] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4 text-sky-300" />
              हिन्दी आवाज़ सुनें
            </button>
          </div>
        </section>

        {/* Core Animation */}
        <section className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5">
          <h2 className="font-display text-base font-semibold text-[#eef6ff]">
            AI Core Motion
          </h2>
          <p className="mt-0.5 text-xs text-[#98b2d1]">
            Adjust the rotation speed of the circular arc reactor core.
          </p>
          <div
            className="mt-3 grid grid-cols-3 gap-2"
            role="group"
            aria-label="AI core motion intensity"
          >
            {(
              [
                { value: 'standard', label: 'Standard' },
                { value: 'subtle', label: 'Subtle' },
                { value: 'reduced', label: 'Reduced' },
              ] as Array<{ value: CoreMotion; label: string }>
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => onUpdateSettings({ coreMotion: option.value })}
                className={`min-h-[44px] rounded-xl border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  settings.coreMotion === option.value
                    ? 'border-sky-400/60 bg-sky-400/15 text-sky-100'
                    : 'border-sky-400/15 bg-[#060d1c] text-[#98b2d1] hover:text-[#eef6ff]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {/* API Integration Status (Informational Only — no API key inputs) */}
        <section className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5">
          <h2 className="font-display text-base font-semibold text-[#eef6ff]">
            API Integration Status
          </h2>
          <p className="mt-1 text-xs text-[#98b2d1]">
            Chat and both free daily media studios run through the server using
            your AI Studio secret configuration. Credits reset automatically every
            day at 12:00 AM.
          </p>
          <ul className="mt-4 divide-y divide-sky-400/10">
            <li className="py-3 first:pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div>
                <p className="text-sm font-medium text-[#eef6ff]">
                  Conversational AI Chat
                </p>
                <p className="text-xs text-[#98b2d1]">
                  Server-side official Gemini API with Hindi, Hinglish, and English context memory.
                </p>
              </div>
              <span className="text-xs font-medium text-sky-300 shrink-0">
                {!apiHealth.checked
                  ? 'Checking…'
                  : apiHealth.geminiConfigured
                    ? `Connected · ${apiHealth.model}`
                    : 'Setup needed · Settings > Secrets'}
              </span>
            </li>
            {MEDIA_STUDIO_ROWS.map((row) => (
              <li
                key={row.name}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
              >
                <div>
                  <p className="text-sm font-medium text-[#eef6ff]">{row.name}</p>
                  <p className="text-xs text-[#98b2d1]">{row.detail}</p>
                </div>
                <span className="text-xs font-medium text-sky-300 shrink-0">
                  {row.status}
                </span>
              </li>
            ))}
            <li className="py-3 last:pb-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div>
                <p className="text-sm font-medium text-[#eef6ff]">
                  Voice Input & Playback
                </p>
                <p className="text-xs text-[#98b2d1]">
                  Powered by native Web Speech APIs in your browser.
                </p>
              </div>
              <span className="text-xs font-medium text-[#eef6ff] shrink-0">
                {isSpeechSupported || isTtsSupported ? 'Available' : 'Limited'}
              </span>
            </li>
          </ul>
        </section>

        {/* Local Data Management */}
        <section className="rounded-2xl border border-sky-400/15 bg-[#0a1428] p-5">
          <h2 className="font-display text-base font-semibold text-[#eef6ff]">
            Local Data
          </h2>
          <p className="mt-1 text-xs text-[#98b2d1]">
            Conversations, generated images & videos, and settings stay stored in your browser.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                onExportData();
                showFeedback('Exported chat history, media, and settings as JSON.');
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-sky-400/20 bg-[#060d1c] px-4 py-2 text-xs font-medium text-[#eef6ff] hover:border-sky-400/45 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-sky-300" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                onRestoreSamples();
                showFeedback('Sample English and Hindi conversations restored.');
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-sky-400/20 bg-[#060d1c] px-4 py-2 text-xs font-medium text-[#eef6ff] hover:border-sky-400/45 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-sky-300" />
              Restore samples
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              Clear all data
            </button>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all saved data?"
        description="This permanently removes your saved conversations, generated images and storyboard videos, and resets settings to default. Today's daily credit usage is preserved."
        confirmLabel="Clear all data"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          onClearAllData();
          setConfirmClearOpen(false);
          showFeedback('All local data cleared and defaults restored.');
        }}
      />
    </div>
  );
}
