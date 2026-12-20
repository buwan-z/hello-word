export interface Word {
  id: string;
  word: string;
  phonetic: string;
  definitions: string; // JSON string
  examples: string; // JSON string
  tags: string; // JSON string
  source_type: string;
  source_context: string;
  added_at: string;
  repetitions: number;
  ease_factor: number;
  interval_days: number;
  next_review_at: string | null;
  last_review_at: string | null;
  review_count: number;
  correct_count: number;
  mastery_level: number;
  is_archived: number;
}

export interface OnlineLookupResult {
  word: string;
  phonetic: string;
  definitions: Array<{ pos: string; meaning: string }>;
  examples: string[];
  tags: string[];
  source_type: string;
  source_context: string;
  provider: string;
}

export interface EcdictStatus {
  enabled: boolean;
  auto_import: boolean;
  csv_path: string;
  csv_exists: boolean;
  entry_count: number;
  last_import_at: string;
}

export interface GameState {
  coins: number;
  current_combo: number;
  max_combo: number;
  current_streak_days: number;
  max_streak_days: number;
  last_study_date: string | null;
  daily_goal: number;
  daily_goal_reward_claimed_date: string | null;
}

export interface Pet {
  id: string;
  name: string;
  pet_type: string;
  level: number;
  exp: number;
  exp_required?: number;
  mood: number;
  intimacy: number;
}

export interface DailyStats {
  date: string;
  words_added: number;
  words_reviewed: number;
  correct_count: number;
  wrong_count: number;
  coins_earned: number;
  max_combo: number;
  goal_completed: number;
}

export interface WeeklyStat {
  date: string;
  day_label: string;
  words_added: number;
  words_reviewed: number;
  correct_count: number;
  wrong_count: number;
  coins_earned: number;
  max_combo: number;
}

export interface DashboardData {
  game_state: GameState;
  pet: Pet;
  total_words: number;
  mastered_words: number;
  due_words: number;
  today_stats: DailyStats;
}

export interface ReviewResult {
  is_correct: boolean;
  coins_earned: number;
  combo: number;
  pet_leveled: boolean;
}

export interface ExportResult {
  success: boolean;
  imported?: number;
  skipped?: number;
  error?: string;
}

export interface ArenaRating {
  rating: number;
  max_rating: number;
  matches: number;
  wins: number;
}

import type { StreamVoiceEvent, StreamVoiceStart, VoiceCallAnswer, VoiceCallOffer, VoiceSettings, VoiceSettingsInput, VoiceTurn } from '../../electron/voiceTypes';

export type Page =
  | "dashboard"
  | "dictionary"
  | "wordbook"
  | "review"
  | "stats"
  | "pasture"
  | "arena"
  | "voice"
  | "settings";

declare global {
  interface Window {
    wordIsekai: {
      searchDictionary: (query: string) => Promise<Word[]>;
      lookupWordOnline: (query: string) => Promise<OnlineLookupResult | null>;
      getEcdictStatus: () => Promise<EcdictStatus | null>;
      importEcdict: (csvPath?: string) => Promise<any>;
      addWord: (input: any) => Promise<Word | null>;
      updateWord: (id: string, input: any) => Promise<Word | null>;
      deleteWord: (id: string) => Promise<void>;
      listWords: (filter: any) => Promise<Word[]>;
      getAllTags: () => Promise<string[]>;
      importWords: (data: string, format: string) => Promise<ExportResult>;
      exportWords: (format: string) => Promise<string>;
      getDueReviewWords: (limit: number) => Promise<Word[]>;
      submitReviewAnswer: (input: any) => Promise<ReviewResult | null>;
      getReviewSummary: (sessionId: string) => Promise<any>;
      getDashboard: () => Promise<DashboardData | null>;
      getWeeklyStats: () => Promise<WeeklyStat[]>;
      getMostWrongWords: (limit: number) => Promise<any[]>;
      getPet: () => Promise<Pet | null>;
      purchasePetItem: (item: any) => Promise<any>;
      getSettings: () => Promise<Record<string, string>>;
      updateSettings: (input: Record<string, string>) => Promise<any>;
      claimDailyReward: () => Promise<any>;
      getPastureShopItems: () => Promise<any[]>;
      purchasePastureItem: (itemKey: string) => Promise<any>;
      getPastureInventory: () => Promise<any[]>;
      getPastureBlessing: (context: {
        name?: string;
        level?: number;
        mood?: number;
        intimacy?: number;
        recent?: string[];
      }) => Promise<{ success: boolean; blessings?: string[]; model?: string; reason?: string }>;
      getArenaRating: () => Promise<ArenaRating | null>;
      updateArenaRating: (newRating: number, won: boolean) => Promise<any>;
      arenaBotAnswer: (
        words: string[],
        optionsList: string[][],
        botDifficulty: string,
      ) => Promise<number[]>;
      getVoiceSettings: () => Promise<VoiceSettings>;
      saveVoiceSettings: (input: VoiceSettingsInput) => Promise<VoiceSettings>;
      startVoiceCall: (offer: VoiceCallOffer) => Promise<VoiceCallAnswer>;
      hangupVoiceCall: (callId: string) => Promise<void>;
      reviewVoiceCall: (turns: VoiceTurn[], words: string[]) => Promise<string>;
      startStreamVoice: (input: StreamVoiceStart) => Promise<void>;
      sendStreamVoice: (id: string, pcm: string) => void;
      interruptStreamVoice: (id: string) => void;
      finishStreamVoice: (id: string, pcm?: string) => Promise<void>;
      closeStreamVoice: (id: string) => void;
      onStreamVoice: (callback: (event: StreamVoiceEvent) => void) => () => void;
      onNavigate: (callback: (page: string) => void) => void;
    };
  }
}
