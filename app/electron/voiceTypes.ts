export type VoiceScenario = 'free' | 'cafe' | 'travel' | 'interview' | 'review';
export type VoicePurpose = 'voice' | 'review';
export const voiceProviders = ['buwan', 'openai', 'deepseek', 'gemini', 'minicpm'] as const;
export type VoiceProvider = typeof voiceProviders[number];
export type StreamProvider = 'deepseek' | 'gemini' | 'minicpm';
export function isLocalVoiceProvider(provider: VoiceProvider) { return provider === 'buwan' || provider === 'minicpm'; }

export const providerLabels: Record<VoiceProvider, string> = {
  buwan: 'buwan-3090 · LocalAI', openai: 'OpenAI 兼容', deepseek: 'DeepSeek', gemini: 'Gemini', minicpm: 'MiniCPM-o 4.5 · 3090',
};

export const voiceDefaults: Record<VoicePurpose, Record<VoiceProvider, { baseUrl: string; model: string }>> = {
  voice: {
    buwan: { baseUrl: '', model: 'word-isekai-realtime' },
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-realtime-2.1-mini' },
    deepseek: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-live-1' },
    minicpm: { baseUrl: '', model: 'MiniCPM-o-4_5-Q4_K_M.gguf' },
  },
  review: {
    buwan: { baseUrl: '', model: 'word-isekai-realtime' },
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna' },
    deepseek: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-3.5-flash' },
    minicpm: { baseUrl: '', model: '' },
  },
};

export interface VoiceTurn { role: 'user' | 'assistant'; text: string }
export interface VoiceScenarioInput { scenario: VoiceScenario; words: string[] }
export interface VoiceCallOffer extends VoiceScenarioInput { sdp: string }
export interface VoiceCallAnswer { sdp: string; callId: string; instructions?: string }

export interface VoiceProfile { baseUrl: string; model: string; hasKey: boolean }
export interface VoiceSection { provider: VoiceProvider; profiles: Partial<Record<VoiceProvider, VoiceProfile>> }
export type VoiceSettings = Record<VoicePurpose, VoiceSection>;
export interface VoiceProfileInput { provider: VoiceProvider; baseUrl: string; model: string; apiKey: string }
export type VoiceSettingsInput = Record<VoicePurpose, VoiceProfileInput>;

export interface StreamVoiceStart extends VoiceScenarioInput { id: string }
export type StreamVoiceMessage =
  | { type: 'audio'; pcm: string; sampleRate: number }
  | { type: 'transcript'; role: VoiceTurn['role']; text: string; delta: boolean; final: boolean }
  | { type: 'complete' | 'interrupted' | 'closed' }
  | { type: 'error'; message: string; fatal?: boolean };
export type StreamVoiceEvent = StreamVoiceMessage & { id: string };

export interface StreamVoiceDriver {
  start(): Promise<void>;
  audio(pcm: string): void;
  interrupt(): void;
  finish(pcm?: string): Promise<void>;
  close(): void;
}
