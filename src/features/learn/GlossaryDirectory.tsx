import { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import type { GlossaryEntryData } from '../../data/schemas';
import { Button, Card, EmptyState, Pill } from '../../ui/primitives';

interface GlossaryDirectoryProps {
  entries: GlossaryEntryData[];
}

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'ftth', label: 'FTTH / PON' },
  { id: 'optical', label: 'Optics' },
  { id: 'isp', label: 'ISP & Core' },
  { id: 'switching', label: 'Switching' },
  { id: 'copper', label: 'Copper' },
] as const;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function firstLetterOf(term: string): string {
  const ch = term.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(ch) ? ch : '#';
}

export function GlossaryDirectory({ entries }: GlossaryDirectoryProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['id']>('all');

  const sortedFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((item) => {
        if (category !== 'all' && item.category !== category) return false;
        if (!q) return true;
        return (
          item.term.toLowerCase().includes(q) ||
          item.fullName.toLowerCase().includes(q) ||
          item.definition.toLowerCase().includes(q) ||
          (item.aliases ?? []).some((a) => a.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.term.localeCompare(b.term));
  }, [category, entries, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, GlossaryEntryData[]>();
    for (const entry of sortedFiltered) {
      const letter = firstLetterOf(entry.term);
      const list = map.get(letter) ?? [];
      list.push(entry);
      map.set(letter, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [sortedFiltered]);

  const availableLetters = useMemo(() => new Set(grouped.map(([letter]) => letter)), [grouped]);

  const scrollToLetter = (letter: string) => {
    const el = document.getElementById(`glossary-letter-${letter}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Search + Category Pills */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search glossary terms (OLT, BiDi, dBm...)"
            aria-label="Search glossary"
            className="w-full rounded-full border border-white/[0.08] bg-[#111827]/80 py-2.5 pr-9 pl-10 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-[#22D3EE] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear glossary search"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <Pill
              key={cat.id}
              active={category === cat.id}
              onClick={() => setCategory(cat.id)}
            >
              <span className="whitespace-nowrap">{cat.label}</span>
            </Pill>
          ))}
        </div>
      </div>

      {/* A-Z Jump Bar */}
      <nav
        aria-label="Glossary A to Z jump"
        className="flex flex-wrap items-center gap-1 rounded-[14px] border border-white/[0.06] bg-[#111827]/70 p-2"
      >
        {ALPHABET.map((letter) => {
          const hasEntries = availableLetters.has(letter);
          return (
            <button
              key={letter}
              type="button"
              disabled={!hasEntries}
              onClick={() => scrollToLetter(letter)}
              className={`h-7 min-w-[28px] rounded-[8px] font-mono text-xs transition-colors ${
                hasEntries
                  ? 'text-slate-200 hover:bg-[#22D3EE]/16 hover:text-[#67E8F9] cursor-pointer'
                  : 'text-slate-600 cursor-default'
              }`}
            >
              {letter}
            </button>
          );
        })}
      </nav>

      {/* Grouped Searchable List */}
      {grouped.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
          title="No glossary terms match your filter"
          description={`Nothing matched "${query}". Clear the search or switch back to All.`}
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
            >
              Reset glossary filter
            </Button>
          }
        />
      ) : (
        <div className="space-y-8">
          {grouped.map(([letter, list]) => (
            <section
              key={letter}
              id={`glossary-letter-${letter}`}
              className="scroll-mt-24 space-y-3"
            >
              <h3 className="font-mono text-xs font-semibold tracking-wider text-[#22D3EE] border-b border-white/[0.06] pb-1.5">
                {letter}
              </h3>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {list.map((entry) => (
                  <Card key={entry.id} className="p-4 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="text-base font-semibold text-slate-100">{entry.term}</h4>
                      <span className="font-mono text-[11px] text-slate-500">{entry.category}</span>
                    </div>
                    <div className="text-xs font-medium text-slate-300">{entry.fullName}</div>
                    <p className="text-xs leading-[1.6] text-slate-400">{entry.definition}</p>
                    <p className="pt-1.5 text-[11px] leading-relaxed text-slate-400 border-t border-white/[0.05]">
                      <span className="font-medium text-slate-300">ISP note: </span>
                      {entry.ispContext}
                    </p>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
