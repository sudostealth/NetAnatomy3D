import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore, type AppLanguage } from '../store/useAppStore';

export type LocalizedText = string | { en: string; bn?: string };

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;
const BANGLA_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toBanglaDigits(input: string): string {
  return input.replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function toLatinDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => BANGLA_DIGIT_MAP[d] ?? d);
}

/**
 * Formats numbers or strings containing numbers using Bangla digits
 * when `language === 'bn'` and `useBanglaDigits === true`.
 */
export function formatLocalizedDigits(
  value: string | number | null | undefined,
  language: AppLanguage,
  useBanglaDigits: boolean,
): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return language === 'bn' && useBanglaDigits ? toBanglaDigits(text) : toLatinDigits(text);
}

/**
 * Resolves a localized `{ en, bn }` object or plain string.
 * Falls back to English only if `bn` is missing or empty.
 */
export function resolveLocalized(
  field: LocalizedText | null | undefined,
  language: AppLanguage,
): string {
  if (!field) return '';
  if (typeof field === 'string') return field;
  if (language === 'bn' && typeof field.bn === 'string' && field.bn.trim().length > 0) {
    return field.bn;
  }
  return field.en ?? '';
}

/**
 * Primary localization hook exposing:
 * - `t`: react-i18next translator
 * - `language`: 'en' | 'bn'
 * - `isBn`: boolean shortcut
 * - `useBanglaDigits`: digit script toggle
 * - `l(field)`: resolves `{ en, bn }` localized data fields with safe English fallback
 * - `n(value)`: formats digits according to language + digits toggle
 */
export function useLocale(ns?: string | string[]) {
  const { t, i18n } = useTranslation(ns);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const useBanglaDigits = useAppStore((s) => s.useBanglaDigits);
  const setUseBanglaDigits = useAppStore((s) => s.setUseBanglaDigits);

  const l = useCallback(
    (field: LocalizedText | null | undefined) => resolveLocalized(field, language),
    [language],
  );

  const n = useCallback(
    (value: string | number | null | undefined) =>
      formatLocalizedDigits(value, language, useBanglaDigits),
    [language, useBanglaDigits],
  );

  return {
    t,
    i18n,
    language,
    isBn: language === 'bn',
    useBanglaDigits,
    setLanguage,
    setUseBanglaDigits,
    l,
    n,
  };
}
