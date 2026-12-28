"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  ExternalLinkIcon,
  SendIcon,
} from "@/components/Icons";
import { TreeAnalytics, TreeNode } from "@/lib/auspice";

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  traces?: string[];
  model?: string;
  ms?: number;
  showChart?: boolean;
  highlightClade?: string | null;
};

type Props = {
  analytics: TreeAnalytics;
  clickedTip: TreeNode | null;
  onClearClickedTip: () => void;
  onHighlightClade: (clade: string | null) => void;
  onClose?: () => void;
};

export default function AiAssistant({
  analytics,
  clickedTip,
  onClearClickedTip,
  onHighlightClade,
  onClose,
}: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const top = analytics.clades[0];
    const second = analytics.clades[1];
    const intro = top
      ? `Loaded **${analytics.totalGenomes} ${analytics.state} ${analytics.subtype}** HA sequences (${analytics.dateSpan}). **${top.clade}** leads at **${top.pct.toFixed(1)}%** (${top.n}/${analytics.totalGenomes}, 95% CI ${(top.ci95[0] * 100).toFixed(1)}–${(top.ci95[1] * 100).toFixed(1)}%)${
          second
            ? `, followed by **${second.clade}** at ${second.pct.toFixed(1)}% (${second.n})`
            : ""
        }. Ask about clade shifts, lineages, divergence, or click any tip on the tree.`
      : `Loaded ${analytics.state} ${analytics.subtype}. Ask a question about this tree.`;

    setMessages([
      {
        id: `init_${analytics.state}_${analytics.subtype}`,
        role: "assistant",
        text: intro,
        traces: [
          `auspice_r2_load state="${analytics.state}" subtype="${analytics.subtype}" n=${analytics.totalGenomes}`,
          `wilson_ci95 clades=${analytics.clades.length} span="${analytics.dateSpan}"`,
        ],
        showChart: true,
      },
    ]);
  }, [analytics.state, analytics.subtype, analytics.totalGenomes]);

  useEffect(() => {
    if (!clickedTip) return;
    const q = `Tell me about isolate ${clickedTip.strain} (${clickedTip.accession}) — its clade, lineage, divergence, and how it fits into ${analytics.state} ${analytics.subtype}.`;
    sendQuestion(q, clickedTip);
    onClearClickedTip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clickedTip]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, loading]);

  async function sendQuestion(question: string, tip: TreeNode | null = null) {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    const userMsg: Message = {
      id: `u_${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg].map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history: nextHistory.slice(-6),
          analytics,
          focusedTip: tip
            ? {
                accession: tip.accession,
                strain: tip.strain,
                date: tip.date,
                clade: tip.clade,
                lineage: tip.lineage,
                div: tip.div,
              }
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: data.answer,
          traces: data.traces,
          model: data.model,
          ms: data.ms,
          showChart: data.showChart,
          highlightClade: data.highlightClade,
        },
      ]);
      if (data.highlightClade) {
        onHighlightClade(data.highlightClade);
      }
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "assistant",
          text: `Could not complete that request: ${e instanceof Error ? e.message : String(e)}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function renderSimpleMarkdown(text: string) {
    const html = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(
        /\*\*([^*]+)\*\*/g,
        '<strong class="font-semibold text-[var(--ink-primary)]">$1</strong>'
      )
      .replace(
        /`([^`]+)`/g,
        '<code class="rounded-[4px] bg-[var(--surface-subtle)] px-1 py-0.5 font-mono text-[11px] text-[var(--ink-primary)]">$1</code>'
      )
      .replace(/\n/g, "<br/>");
    return <div dangerouslySetInnerHTML={{ __html: html }} />;
  }

  const chips = [
    `Which clades shifted most in ${analytics.state} recently?`,
    `Show the latest 5 isolates in ${analytics.state}`,
    `Which isolate has the highest divergence and why?`,
  ];

  return (
    <aside className="flex h-full flex-col overflow-hidden bg-[var(--surface-card)] lg:border-l lg:border-[var(--border-default)]">
      {/* Assistant Header */}
      <div className="border-b border-[var(--border-default)] px-4 py-3.5 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-[var(--ink-primary)]">
              SPMS AI Assistant
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              Gemini 3.5 Flash-Lite · Grounded in R2 Auspice JSON
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI assistant"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] cursor-pointer lg:hidden"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
          Context: {analytics.state} · {analytics.subtype} ·{" "}
          {analytics.totalGenomes.toLocaleString()} seqs
        </div>
      </div>

      {/* Chat Messages */}
      <div
        ref={logRef}
        className="flex flex-1 flex-col gap-4 overflow-y-auto p-4"
      >
        {messages.map((m) =>
          m.role === "user" ? (
            <div
              key={m.id}
              className="max-w-[88%] self-end rounded-lg bg-[var(--surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-primary)]"
            >
              {m.text}
            </div>
          ) : (
            <div
              key={m.id}
              className="flex flex-col gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--surface-card)] p-3.5 text-xs leading-relaxed text-[var(--ink-secondary)]"
            >
              {/* Hairline-accented execution trace (no nested bordered box) */}
              {m.traces && m.traces.length > 0 && (
                <div className="space-y-0.5 border-l-2 border-teal-700/60 pl-2.5 font-mono text-[10.5px] text-[var(--ink-muted)] dark:border-teal-400/60">
                  {m.traces.map((t, i) => (
                    <div key={i} className="flex items-center gap-1.5 truncate">
                      <CheckIcon
                        size={11}
                        className="shrink-0 text-teal-700 dark:text-teal-400"
                      />
                      <span className="truncate">{t}</span>
                    </div>
                  ))}
                  {m.model && (
                    <div className="flex items-center gap-1.5 text-teal-800 dark:text-teal-300">
                      <CheckIcon size={11} className="shrink-0" />
                      <span>
                        {m.model} ·{" "}
                        {m.ms ? `${(m.ms / 1000).toFixed(2)}s` : "done"}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {renderSimpleMarkdown(m.text)}

              {/* Hairline-divided Clade Share breakdown (no nested bordered card) */}
              {m.showChart && analytics.clades.length > 0 && (
                <div className="space-y-2 border-t border-[var(--border-default)] pt-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Clade Share (95% Wilson CI)
                  </div>
                  <div className="space-y-2">
                    {analytics.clades.slice(0, 5).map((c) => {
                      const lo = c.ci95[0] * 100;
                      const hi = c.ci95[1] * 100;
                      return (
                        <button
                          key={c.clade}
                          type="button"
                          onClick={() => onHighlightClade(c.clade)}
                          className="group flex w-full flex-col gap-1 rounded-[4px] py-0.5 text-left cursor-pointer"
                          title={`Highlight ${c.clade} on tree`}
                        >
                          <div className="flex justify-between gap-2 text-[11px]">
                            <span className="font-mono font-medium text-[var(--ink-primary)] group-hover:text-teal-800 dark:group-hover:text-teal-300">
                              {c.clade}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                              <span className="font-semibold">
                                {c.pct.toFixed(1)}%
                              </span>{" "}
                              <span className="text-[var(--ink-muted)]">
                                ({c.n} · {lo.toFixed(0)}–{hi.toFixed(0)}%)
                              </span>
                            </span>
                          </div>
                          <div className="relative h-2 rounded-[3px] bg-[var(--surface-subtle)]">
                            <div
                              className="h-full rounded-[3px]"
                              style={{
                                width: `${Math.min(100, c.pct)}%`,
                                backgroundColor: c.color,
                              }}
                            />
                            <div
                              className="absolute top-[3px] h-[2px] bg-[var(--ink-primary)]"
                              style={{
                                left: `${lo}%`,
                                width: `${Math.max(1, hi - lo)}%`,
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )
        )}

        {loading && (
          <div className="flex items-center gap-2 px-1 text-xs text-[var(--ink-muted)]">
            <span className="h-2 w-2 animate-pulse rounded-[2px] bg-teal-700 dark:bg-teal-400" />
            <span>
              Analyzing {analytics.state} {analytics.subtype} phylogeny…
            </span>
          </div>
        )}
      </div>

      {/* Suggestion Prompts + Input */}
      <div className="border-t border-[var(--border-default)] bg-[var(--surface-page)]/60 p-3 space-y-2.5 shrink-0">
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => sendQuestion(c)}
              disabled={loading}
              className="rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 text-left text-[11px] font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] disabled:opacity-50 cursor-pointer"
            >
              {c}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const val = input;
            setInput("");
            sendQuestion(val);
          }}
          className="flex items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1.5 focus-within:border-teal-700 dark:focus-within:border-teal-400"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${analytics.state} ${analytics.subtype} clades, trends…`}
            className="flex-1 bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none"
          />
          <button
            type="submit"
            aria-label="Send question"
            disabled={loading || !input.trim()}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[4px] bg-teal-700 text-white transition hover:bg-teal-800 disabled:opacity-40 dark:bg-teal-400 dark:text-slate-950 dark:hover:bg-teal-300 cursor-pointer"
          >
            <SendIcon size={13} />
          </button>
        </form>

        <div className="flex items-center justify-between pt-0.5 text-[11px] text-[var(--ink-muted)]">
          <a
            href="https://github.com/propenster-labs/swine-flu-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] hover:underline"
          >
            <span>Propenster Labs · GitHub</span>
            <ExternalLinkIcon size={11} />
          </a>
          <a
            href="https://spms.propenster.me"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline dark:text-teal-300"
          >
            <span>SPMS</span>
            <ExternalLinkIcon size={11} />
          </a>
        </div>
      </div>
    </aside>
  );
}
