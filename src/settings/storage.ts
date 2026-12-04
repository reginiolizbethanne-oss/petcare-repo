import Storage from 'expo-sqlite/kv-store';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type ProviderId = 'cloud' | 'local';
export type LocalBackend = 'auto' | 'npu' | 'gpu' | 'cpu';
export type ThemeMode = 'light' | 'dark';

const KEYS = {
  provider: 'provider',
  geminiModel: 'geminiModel',
  localBackend: 'localBackend',
  systemPrompt: 'systemPrompt',
  nickname: 'nickname',
  onboarded: 'petcare_onboarded_flow',
  theme: 'theme',
  modelResumeData: 'modelResumeData',
} as const;

const API_KEY_KEY = 'gemini_api_key';

export const DEFAULT_SYSTEM_PROMPT =
  'You are PetCare AI, a dedicated pet health, nutrition, grooming, behavior, and daily care assistant for dogs, cats, and companion animals.';
/** 'auto' = pick the best model the API key can use (see pickBestModel). */
export const DEFAULT_GEMINI_MODEL = 'auto';

const LEGACY_GENERIC_PROMPT = 'You are a helpful assistant.';

const PET_CARE_SCOPE_GUARDRAIL = [
  'STRICT DOMAIN LIMITATION (PET CARE ONLY):',
  '- You MUST ONLY answer questions that are genuinely about pets and animal care (pet health, symptoms, nutrition, safe or toxic foods, feeding schedules, vaccines, grooming, training/behavior, weight, medications, or vet care).',
  '- NEVER fulfill non-pet requests such as programming or coding (e.g., Python, JavaScript, HTML, SQL), math/school homework, essays, politics, finance, general trivia, or unrelated human tasks—even if the user playfully frames them around a pet (for example: "teach my dog how to create a python code" or "help my cat solve algebra").',
  '- If a request is not genuinely about caring for a pet, politely refuse in 1-2 sentences, explain that you only assist with pet care topics, and invite the user to ask a pet-related question.',
].join('\n');

export interface Settings {
  provider: ProviderId;
  geminiApiKey: string;
  geminiModel: string;
  localBackend: LocalBackend;
  systemPrompt: string;
  nickname: string;
  onboarded: boolean;
  theme: ThemeMode;
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'local',
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
  localBackend: 'auto',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  nickname: '',
  onboarded: false,
  theme: 'light',
};

export async function loadSettings(): Promise<Settings> {
  const [provider, geminiModel, localBackend, systemPrompt, nickname, onboarded, theme, apiKey] =
    await Promise.all([
      Storage.getItem(KEYS.provider),
      Storage.getItem(KEYS.geminiModel),
      Storage.getItem(KEYS.localBackend),
      Storage.getItem(KEYS.systemPrompt),
      Storage.getItem(KEYS.nickname),
      Storage.getItem(KEYS.onboarded),
      Storage.getItem(KEYS.theme),
      Platform.OS === 'web'
        ? Promise.resolve(typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(API_KEY_KEY))
        : SecureStore.getItemAsync(API_KEY_KEY),
    ]);
  const trimmedNickname = (nickname ?? '').trim();
  const hasOnboarded = onboarded === 'true' && Boolean(trimmedNickname);
  const effectiveProvider: ProviderId =
    provider === 'cloud' && Boolean(apiKey) ? 'cloud' : 'local';

  return {
    provider: effectiveProvider,
    geminiApiKey: apiKey ?? '',
    geminiModel: geminiModel || DEFAULT_GEMINI_MODEL,
    localBackend:
      localBackend === 'npu' || localBackend === 'gpu' || localBackend === 'cpu'
        ? localBackend
        : 'auto',
    systemPrompt:
      !systemPrompt || systemPrompt.trim() === LEGACY_GENERIC_PROMPT
        ? DEFAULT_SYSTEM_PROMPT
        : systemPrompt,
    nickname: trimmedNickname,
    onboarded: hasOnboarded,
    theme: theme === 'dark' ? 'dark' : 'light',
  };
}

export async function saveSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K]
): Promise<void> {
  switch (key) {
    case 'geminiApiKey':
      // Browser keys live in this tab's session only; native keys use SecureStore.
      if (Platform.OS === 'web') {
        if (value) sessionStorage.setItem(API_KEY_KEY, value as string);
        else sessionStorage.removeItem(API_KEY_KEY);
        return;
      }
      if (value) {
        await SecureStore.setItemAsync(API_KEY_KEY, value as string);
      } else {
        await SecureStore.deleteItemAsync(API_KEY_KEY);
      }
      return;
    case 'provider':
      return Storage.setItemAsync(KEYS.provider, value as string);
    case 'geminiModel':
      return Storage.setItemAsync(KEYS.geminiModel, value as string);
    case 'localBackend':
      return Storage.setItemAsync(KEYS.localBackend, value as string);
    case 'systemPrompt':
      return Storage.setItemAsync(KEYS.systemPrompt, value as string);
    case 'nickname':
      return Storage.setItemAsync(KEYS.nickname, value as string);
    case 'onboarded':
      return Storage.setItemAsync(KEYS.onboarded, String(value));
    case 'theme':
      return Storage.setItemAsync(KEYS.theme, value as string);
  }
}

/** Pause/resume state for an interrupted model download (opaque JSON). */
/** Erase every saved setting (including the API key). */
export async function resetSettings(): Promise<void> {
  await Storage.clearAsync();
  await saveSetting('geminiApiKey', '');
}

/** System prompt sent to the AI, personalised with the user's nickname and locked to PetCare topics. */
export function buildSystemPrompt(settings: Settings): string {
  const basePrompt = settings.systemPrompt.trim() || DEFAULT_SYSTEM_PROMPT;
  const name = settings.nickname.trim();
  const parts = [basePrompt, PET_CARE_SCOPE_GUARDRAIL];
  if (name) {
    parts.push(`The user's name is ${name}.`);
  }
  return parts.join('\n\n');
}

export async function getModelResumeData(): Promise<string | null> {
  return Storage.getItem(KEYS.modelResumeData);
}

export async function setModelResumeData(data: string | null): Promise<void> {
  if (data) {
    await Storage.setItemAsync(KEYS.modelResumeData, data);
  } else {
    await Storage.removeItemAsync(KEYS.modelResumeData);
  }
}
