import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  GitCompare,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Upload,
} from 'lucide-react';
import {
  CliSession,
  createInitialCliState,
  diffConfigs,
  type CliVendor,
} from '../../sim/cli';
import { WinBoxPanel } from './WinBoxPanel';

interface TerminalLine {
  id: number;
  kind: 'prompt' | 'out' | 'err' | 'sys';
  text: string;
}

interface SimTerminalPanelProps {
  defaultVendor?: CliVendor;
  hostname?: string;
  model?: string;
  compact?: boolean;
}

const PAGE_SIZE = 14;

export function SimTerminalPanel({
  defaultVendor = 'routeros',
  hostname,
  model,
  compact = false,
}: SimTerminalPanelProps) {
  const [vendor, setVendor] = useState<CliVendor>(defaultVendor);
  const sessionRef = useRef(
    new CliSession(createInitialCliState({ vendor: defaultVendor, hostname, model })),
  );
  const [savedExport, setSavedExport] = useState<string>(() => sessionRef.current.exportConfig());
  const [subView, setSubView] = useState<'terminal' | 'winbox' | 'diff' | 'import'>('terminal');
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [pendingLines, setPendingLines] = useState<TerminalLine[]>([]);
  const [revision, setRevision] = useState(0);
  const lineSeq = useRef(3);
  const [lines, setLines] = useState<TerminalLine[]>([
    { id: 1, kind: 'sys', text: `${sessionRef.current.state.hostname} · ${sessionRef.current.state.version} (simulated)` },
    { id: 2, kind: 'sys', text: 'Type "?" for help, Tab for completion, Ctrl+X for RouterOS Safe Mode, Ctrl+C to cancel.' },
  ]);

  const appendLines = (items: TerminalLine[]) => {
    if (items.length > PAGE_SIZE) {
      setLines((prev) => [...prev, ...items.slice(0, PAGE_SIZE)]);
      setPendingLines(items.slice(PAGE_SIZE));
    } else {
      setLines((prev) => [...prev, ...items]);
    }
  };

  const switchVendor = (next: CliVendor) => {
    setVendor(next);
    sessionRef.current = new CliSession(createInitialCliState({ vendor: next }));
    setSavedExport(sessionRef.current.exportConfig());
    setPendingLines([]);
    setHistory([]);
    setHistoryIdx(-1);
    setSubView('terminal');
    setLines([
      { id: lineSeq.current++, kind: 'sys', text: `Switched to ${next} (${sessionRef.current.state.model})` },
      { id: lineSeq.current++, kind: 'sys', text: 'Type "?" for supported commands.' },
    ]);
    setRevision((r) => r + 1);
  };

  const runCmd = (raw: string) => {
    const sess = sessionRef.current;
    const promptBefore = sess.getPrompt();
    if (pendingLines.length > 0 && raw.trim() === '') {
      appendLines(pendingLines);
      setPendingLines([]);
      return;
    }

    const res = sess.execute(raw);
    if (res.clearScreen) {
      setLines([]);
      setPendingLines([]);
      setInput('');
      return;
    }

    const nextBatch: TerminalLine[] = [
      { id: lineSeq.current++, kind: 'prompt', text: `${promptBefore}${raw}` },
      ...res.lines.map((txt) => ({
        id: lineSeq.current++,
        kind: (res.ok ? 'out' : 'err') as TerminalLine['kind'],
        text: txt,
      })),
    ];
    appendLines(nextBatch);
    if (raw.trim()) {
      setHistory((prev) => [raw, ...prev.slice(0, 49)]);
    }
    setHistoryIdx(-1);
    setInput('');
    setRevision((r) => r + 1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (pendingLines.length > 0 && input.trim() === '') {
        const chunk = pendingLines.slice(0, PAGE_SIZE);
        setLines((prev) => [...prev, ...chunk]);
        setPendingLines(pendingLines.slice(PAGE_SIZE));
        return;
      }
      runCmd(input);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const hits = sessionRef.current.complete(input);
      if (hits.length === 1) {
        setInput(hits[0] + ' ');
      } else if (hits.length > 1) {
        appendLines([
          { id: lineSeq.current++, kind: 'sys', text: `Completions: ${hits.join('  |  ')}` },
        ]);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.min(history.length - 1, historyIdx + 1);
      if (next >= 0 && history[next]) {
        setHistoryIdx(next);
        setInput(history[next]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = historyIdx - 1;
      setHistoryIdx(next);
      setInput(next >= 0 ? (history[next] ?? '') : '');
    } else if (e.ctrlKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      setPendingLines([]);
      setLines((prev) => [...prev, { id: lineSeq.current++, kind: 'sys', text: `${sessionRef.current.getPrompt()}${input}^C` }]);
      setInput('');
    } else if (e.ctrlKey && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      const r = sessionRef.current.toggleSafeMode();
      appendLines(r.lines.map((t) => ({ id: lineSeq.current++, kind: 'sys', text: t })));
      setRevision((rv) => rv + 1);
    }
  };

  const handleCopy = () => {
    const text = lines.map((l) => l.text).join('\n');
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleSaveBaseline = () => {
    setSavedExport(sessionRef.current.exportConfig());
    appendLines([{ id: lineSeq.current++, kind: 'sys', text: 'Saved current running config as diff baseline.' }]);
  };

  const handleLoadSolution = () => {
    const res = sessionRef.current.loadLabSolution();
    appendLines(res.lines.map((t) => ({ id: lineSeq.current++, kind: 'out', text: t })));
    setRevision((r) => r + 1);
  };

  const handleResetDevice = () => {
    const res = sessionRef.current.resetDevice();
    setPendingLines([]);
    appendLines(res.lines.map((t) => ({ id: lineSeq.current++, kind: 'sys', text: t })));
    setRevision((r) => r + 1);
  };

  const handleImport = () => {
    const res = sessionRef.current.importConfig(importText);
    appendLines(res.lines.map((t) => ({ id: lineSeq.current++, kind: 'out', text: t })));
    setSubView('terminal');
    setImportText('');
    setRevision((r) => r + 1);
  };

  const currentExport = sessionRef.current.exportConfig();
  const diffLines = diffConfigs(savedExport, currentExport);

  return (
    <div className="rounded-[14px] border border-white/[0.1] bg-[#090E18] overflow-hidden" data-rev={revision}>
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#111827] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Terminal className="h-3.5 w-3.5 text-cyan-400 mr-1" aria-hidden="true" />
          {(['routeros', 'olt', 'cisco', 'huawei'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => switchVendor(v)}
              className={`rounded px-2 py-1 text-xs font-medium cursor-pointer ${
                vendor === v
                  ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {v === 'routeros' ? 'RouterOS v7' : v === 'olt' ? 'OLT CLI' : v === 'cisco' ? 'Cisco IOS' : 'Huawei VRP'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {vendor === 'routeros' && (
            <>
              <button
                type="button"
                onClick={() => {
                  const r = sessionRef.current.toggleSafeMode();
                  appendLines(r.lines.map((t) => ({ id: lineSeq.current++, kind: 'sys', text: t })));
                  setRevision((rv) => rv + 1);
                }}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs cursor-pointer ${
                  sessionRef.current.safeModeActive
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300'
                }`}
              >
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                {sessionRef.current.safeModeActive ? 'Safe Mode ON' : 'Safe Mode'}
              </button>
              <button
                type="button"
                onClick={() => setSubView(subView === 'winbox' ? 'terminal' : 'winbox')}
                className={`rounded border px-2 py-1 text-xs cursor-pointer ${
                  subView === 'winbox'
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300'
                }`}
              >
                WinBox GUI
              </button>
            </>
          )}
          <button type="button" onClick={handleLoadSolution} className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-200 cursor-pointer">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Solution
          </button>
          <button type="button" onClick={() => setSubView(subView === 'diff' ? 'terminal' : 'diff')} className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-xs text-slate-300 cursor-pointer">
            <GitCompare className="h-3 w-3" aria-hidden="true" />
            Diff
          </button>
          <button type="button" onClick={() => setSubView(subView === 'import' ? 'terminal' : 'import')} className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-xs text-slate-300 cursor-pointer">
            <Upload className="h-3 w-3" aria-hidden="true" />
            Import
          </button>
          <button type="button" onClick={handleCopy} className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-xs text-slate-300 cursor-pointer">
            {copied ? <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" onClick={handleResetDevice} className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-xs text-slate-300 cursor-pointer">
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Sub-view content */}
      {subView === 'winbox' && vendor === 'routeros' ? (
        <div className="p-3">
          <WinBoxPanel
            state={sessionRef.current.state}
            onRunCommand={(cmd) => {
              runCmd(cmd);
            }}
          />
        </div>
      ) : subView === 'diff' ? (
        <div className="p-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Config Diff (Saved Baseline vs Running)</span>
            <button type="button" onClick={handleSaveBaseline} className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-xs text-cyan-200 cursor-pointer">
              <Download className="h-3 w-3" aria-hidden="true" />
              Save Baseline
            </button>
          </div>
          <pre className="max-h-[260px] overflow-y-auto rounded bg-[#060910] p-2.5 font-mono text-xs leading-relaxed">
            {diffLines.map((d, i) => (
              <div
                key={i}
                className={
                  d.kind === 'added'
                    ? 'text-emerald-300'
                    : d.kind === 'removed'
                      ? 'text-rose-300'
                      : 'text-slate-400'
                }
              >
                {d.kind === 'added' ? '+ ' : d.kind === 'removed' ? '- ' : '  '}
                {d.text}
              </div>
            ))}
          </pre>
        </div>
      ) : subView === 'import' ? (
        <div className="p-3 space-y-2">
          <div className="text-xs text-slate-300">Paste configuration script lines to restore onto {sessionRef.current.state.hostname}:</div>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={7}
            placeholder="/ip address add address=10.20.0.1/24 interface=ether1"
            className="w-full rounded border border-white/10 bg-[#060910] p-2 font-mono text-xs text-emerald-200"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSubView('terminal')} className="rounded border border-white/10 px-3 py-1 text-xs text-slate-300 cursor-pointer">Cancel</button>
            <button type="button" onClick={handleImport} className="rounded bg-cyan-400 px-3 py-1 text-xs font-semibold text-slate-950 cursor-pointer">Apply Script</button>
          </div>
        </div>
      ) : (
        <div className="p-3 space-y-2">
          <div className={`${compact ? 'h-[210px]' : 'h-[280px]'} overflow-y-auto font-mono text-xs leading-relaxed space-y-0.5`}>
            {lines.map((l) => (
              <div
                key={l.id}
                className={
                  l.kind === 'prompt'
                    ? 'text-cyan-300 whitespace-pre-wrap'
                    : l.kind === 'err'
                      ? 'text-rose-300 whitespace-pre-wrap'
                      : l.kind === 'sys'
                        ? 'text-amber-200 whitespace-pre-wrap'
                        : 'text-slate-200 whitespace-pre-wrap'
                }
              >
                {l.text}
              </div>
            ))}
            {pendingLines.length > 0 && (
              <div className="text-cyan-400 font-semibold">--More-- ({pendingLines.length} lines remaining; press Enter)</div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-white/[0.08] pt-2 font-mono text-xs">
            <span className="text-emerald-400 shrink-0">{sessionRef.current.getPrompt()}</span>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter command (? for help, Tab to complete)"
              className="w-full bg-transparent text-slate-100 outline-none placeholder:text-slate-600"
              aria-label="CLI command input"
            />
          </div>
        </div>
      )}
    </div>
  );
}
