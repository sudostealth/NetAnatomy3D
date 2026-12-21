import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore, type AppLanguage } from '../store/useAppStore';

export type LocalizedText = string | { en: string; bn?: string };

/** True Unicode minus sign (U+2212) and non-breaking space (U+00A0) */
export const MINUS_SIGN = '\u2212';
export const NBSP = '\u00A0';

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
 * Replaces ASCII hyphen minus before digits (e.g. "-16.14") with true Unicode minus (U+2212).
 */
export function formatTechnicalMinus(input: string): string {
  return input.replace(/(^|[\s(])-(?=[0-9০-৯])/g, `$1${MINUS_SIGN}`);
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
  const text = formatTechnicalMinus(String(value));
  return language === 'bn' && useBanglaDigits ? toBanglaDigits(text) : toLatinDigits(text);
}

/**
 * Formats a numeric value + unit with true minus sign (U+2212) and non-breaking space (U+00A0)
 * so lines never split between a number and its unit (e.g., "−16.14\u00A0dBm").
 */
export function formatUnitValue(
  value: number,
  unit: string,
  language: AppLanguage = 'en',
  useBanglaDigits = false,
  decimals?: number,
  showPlus = false,
): string {
  const abs = Math.abs(value);
  const numStr = decimals !== undefined ? abs.toFixed(decimals) : String(abs);
  const sign = value < 0 ? MINUS_SIGN : showPlus && value > 0 ? '+' : '';
  const formatted = `${sign}${numStr}${NBSP}${unit}`;
  return language === 'bn' && useBanglaDigits ? toBanglaDigits(formatted) : formatted;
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
 * - `n(value)`: formats digits with true minus sign (U+2212)
 * - `u(value, unit, decimals?, showPlus?)`: formats number + NBSP + unit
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

  const u = useCallback(
    (value: number, unit: string, decimals?: number, showPlus = false) =>
      formatUnitValue(value, unit, language, useBanglaDigits, decimals, showPlus),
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
    u,
  };
}
