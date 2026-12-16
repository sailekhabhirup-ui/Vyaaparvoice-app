/**
 * Language options for voice entry and spoken summaries.
 * Codes are BCP-47 tags understood by Sarvam Saaras (STT), Mayura
 * (translate) and Bulbul (TTS).
 */
export interface AppLanguage {
  /** Sarvam BCP-47 code */
  code: string;
  /** Display name */
  label: string;
  /** Native-script hint shown next to the label */
  native: string;
  /** Bulbul v4-flash persona voice for this language */
  speaker: string;
}

export const LANGUAGES: AppLanguage[] = [
  { code: "hi-IN", label: "Hindi", native: "हिन्दी", speaker: "shubh_hi_conversation" },
  { code: "hi-IN", label: "Hinglish", native: "हिंग्लिश", speaker: "shubh_hi_conversation" },
  { code: "mr-IN", label: "Marathi", native: "मराठी", speaker: "shubh_mr_conversation" },
  { code: "ta-IN", label: "Tamil", native: "தமிழ்", speaker: "shubh_ta_conversation" },
  { code: "ta-IN", label: "Tanglish", native: "தங்கிளிஷ்", speaker: "shubh_ta_conversation" },
  { code: "te-IN", label: "Telugu", native: "తెలుగు", speaker: "shubh_te_conversation" },
  { code: "kn-IN", label: "Kannada", native: "ಕನ್ನಡ", speaker: "shubh_kn_conversation" },
  { code: "ml-IN", label: "Malayalam", native: "മലയാളം", speaker: "shubh_ml_conversation" },
  { code: "bn-IN", label: "Bengali", native: "বাংলা", speaker: "shubh_bn_conversation" },
  { code: "gu-IN", label: "Gujarati", native: "ગુજરાતી", speaker: "shubh_gu_conversation" },
  { code: "pa-IN", label: "Punjabi", native: "ਪੰਜਾਬੀ", speaker: "shubh_pa_conversation" },
  { code: "en-IN", label: "English", native: "English", speaker: "shubh_en_conversation" },
];

export const DEFAULT_LANGUAGE = "hi-IN";

export function speakerFor(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.speaker ?? "shubh_hi_conversation";
}

export function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code;
}
