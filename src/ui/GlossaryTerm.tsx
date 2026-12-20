import { Fragment, useId, useMemo, useState } from 'react';
import { getGlossaryEntries } from '../data/loader';
import { localizeGlossaryEntry } from '../data/i18n';
import type { GlossaryEntryData } from '../data/schemas';
import { useLocale } from '../lib/i18nFormat';

interface GlossaryLookup {
  entriesByToken: Map<string, GlossaryEntryData>;
  pattern: RegExp;
}

let cachedLookup: GlossaryLookup | null = null;

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getGlossaryLookup(): GlossaryLookup {
  if (cachedLookup) return cachedLookup;

  const entries = getGlossaryEntries();
  const entriesByToken = new Map<string, GlossaryEntryData>();
  const tokens: string[] = [];

  for (const entry of entries) {
    const candidates = [entry.term, ...(entry.aliases ?? [])];
    for (const token of candidates) {
      const lower = token.toLowerCase();
      if (!entriesByToken.has(lower)) {
        entriesByToken.set(lower, entry);
        tokens.push(token);
      }
    }
  }

  // Match longer tokens first (e.g. "SC/APC" before "APC", "SFP+" before "SFP")
  tokens.sort((a, b) => b.length - a.length);

  const joined = tokens.map(escapeRegex).join('|');
  const pattern = new RegExp(`(?<![A-Za-z0-9_])(${joined})(?![A-Za-z0-9_])`, 'g');

  cachedLookup = { entriesByToken, pattern };
  return cachedLookup;
}

interface GlossaryTermProps {
  entry: GlossaryEntryData;
  label?: string;
}

export function GlossaryTerm({ entry, label }: GlossaryTermProps) {
  const { t, language } = useLocale('glossary');
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const localized = useMemo(() => localizeGlossaryEntry(entry, language), [entry, language]);

  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span
        tabIndex={0}
        aria-describedby={open ? tooltipId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="cursor-help border-b border-dotted border-[#22D3EE]/55 text-slate-100 transition-colors hover:border-[#22D3EE] hover:text-[#A5F3FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
      >
        {label ?? localized.term}
      </span>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-[12px] border border-white/[0.12] bg-[#1E293B] p-3 text-left shadow-[0_12px_28px_-10px_rgba(2,6,23,0.75)]"
        >
          <span className="block text-[11px] font-medium text-[#67E8F9]">
            {localized.term}
            <span className="text-slate-400 font-normal">
              {' '}
              · {t(`categories.${localized.category}`, { defaultValue: localized.category })}
            </span>
          </span>
          <span className="mt-0.5 block text-xs font-semibold text-slate-100">
            {localized.fullName}
          </span>
          <span className="mt-1 block text-[11px] leading-relaxed text-slate-300">
            {localized.definition}
          </span>
          <span className="mt-1.5 block border-t border-white/[0.08] pt-1.5 text-[11px] leading-relaxed text-slate-400">
            {localized.ispContext}
          </span>
        </span>
      )}
    </span>
  );
}

interface GlossaryTextProps {
  text: string;
  maxHighlights?: number;
}

export function GlossaryText({ text, maxHighlights = 8 }: GlossaryTextProps) {
  const tokens = useMemo(() => {
    const { entriesByToken, pattern } = getGlossaryLookup();
    const parts: Array<{ kind: 'text'; value: string } | { kind: 'term'; value: string; entry: GlossaryEntryData }> = [];
    const seenIds = new Set<string>();
    let lastIndex = 0;
    let highlightedCount = 0;

    pattern.lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(text);
    while (match !== null) {
      const matchedText = match[1];
      const entry = entriesByToken.get(matchedText.toLowerCase());
      const start = match.index;
      const end = start + matchedText.length;

      if (entry && !seenIds.has(entry.id) && highlightedCount < maxHighlights) {
        if (start > lastIndex) {
          parts.push({ kind: 'text', value: text.slice(lastIndex, start) });
        }
        parts.push({ kind: 'term', value: matchedText, entry });
        seenIds.add(entry.id);
        highlightedCount += 1;
        lastIndex = end;
      }

      match = pattern.exec(text);
    }

    if (lastIndex < text.length) {
      parts.push({ kind: 'text', value: text.slice(lastIndex) });
    }

    return parts;
  }, [maxHighlights, text]);

  return (
    <>
      {tokens.map((tok, i) =>
        tok.kind === 'term' ? (
          <GlossaryTerm key={`${tok.entry.id}-${i}`} entry={tok.entry} label={tok.value} />
        ) : (
          <Fragment key={i}>{tok.value}</Fragment>
        ),
      )}
    </>
  );
}
