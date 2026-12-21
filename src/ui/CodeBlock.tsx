import { useState } from 'react';
import { Check, Copy, WrapText } from 'lucide-react';

export interface CodeBlockProps {
  code: string;
  label?: string;
  className?: string;
  defaultWrap?: boolean;
}

/**
 * High-contrast technical CLI / config block (JetBrains Mono 14px / 1.6)
 * with copy-to-clipboard and soft-wrap toggle. All syntax colors >= 4.5:1 on #0B0F17.
 */
export function CodeBlock({
  code,
  label,
  className = '',
  defaultWrap = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(defaultWrap);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-[12px] border border-white/[0.1] bg-[#0B0F17] ${className}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#111827] px-3.5 py-2">
        <span className="text-[13px] font-medium text-[var(--text-secondary)]">
          {label ?? 'Command'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWrap((w) => !w)}
            aria-pressed={wrap}
            className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <WrapText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{wrap ? 'Wrapped' : 'Wrap'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                <span className="text-[#34D399]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre
        className={`p-4 font-mono text-[14px] leading-[1.6] text-[#E8ECF2] ${
          wrap ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto whitespace-pre'
        }`}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}
