"use client";

import React, { useEffect, useMemo, useState } from "react";
import AiAssistant from "@/components/AiAssistant";
import FilterSelect from "@/components/FilterSelect";
import {
  CheckIcon,
  LinkIcon,
  PanelRightIcon,
} from "@/components/Icons";
import PhyloTree from "@/components/PhyloTree";
import ThemeToggle from "@/components/ThemeToggle";
import {
  AuspiceJson,
  ManifestEntry,
  ParsedTree,
  TreeNode,
  computeAnalytics,
  parseAuspiceJson,
} from "@/lib/auspice";

const R2_BASE_URL =
  process.env.NEXT_PUBLIC_R2_BASE_URL ||
  "https://pub-ca1ade7624504f70b2f2bbe90cdb1c73.r2.dev";

export default function FluAtlasDashboard() {
  const [manifest, setManifest] = useState<ManifestEntry[]>([]);
  const [selectedState, setSelectedState] = useState<string>("Oklahoma");
  const [subtype, setSubtype] = useState<string>("H1");
  const [tree, setTree] = useState<ParsedTree | null>(null);
  const [loadingTree, setLoadingTree] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedClade, setSelectedClade] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [clickedTip, setClickedTip] = useState<TreeNode | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Default AI panel open on Desktop (>=1024px) and collapsed on Tablet/Phone
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setChatOpen(true);
    }
  }, []);

  // Read initial URL params (?state=...&subtype=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const st = params.get("state");
    const sub = params.get("subtype");
    if (st) setSelectedState(st);
    if (sub && /^H\d+$/i.test(sub)) setSubtype(sub.toUpperCase());
  }, []);

  // Load R2 manifest.json
  useEffect(() => {
    fetch(`${R2_BASE_URL}/manifest.json`)
      .then((r) => r.json())
      .then((data: ManifestEntry[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setManifest(data);
          setSelectedState((prev) =>
            data.some((d) => d.state === prev) ? prev : data[0].state
          );
        }
      })
      .catch(() => {});
  }, []);

  // Sync URL query params
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("state", selectedState);
    url.searchParams.set("subtype", subtype);
    window.history.replaceState(null, "", url.toString());
  }, [selectedState, subtype]);

  // Fetch real Auspice v2 JSON from Cloudflare R2
  useEffect(() => {
    let cancelled = false;
    setLoadingTree(true);
    setError(null);
    setSelectedClade(null);

    const safeState = selectedState.replace(/ /g, "_");
    fetch(`${R2_BASE_URL}/auspice_${safeState}_${subtype}.json`)
      .then((r) => {
        if (!r.ok) {
          throw new Error(`Failed to fetch R2 dataset (HTTP ${r.status})`);
        }
        return r.json();
      })
      .then((json: AuspiceJson) => {
        if (!cancelled) {
          setTree(parseAuspiceJson(json));
          setLoadingTree(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setLoadingTree(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedState, subtype]);

  const analytics = useMemo(() => {
    if (!tree) return null;
    return computeAnalytics(tree, selectedState, subtype);
  }, [tree, selectedState, subtype]);

  const currentEntry = manifest.find((m) => m.state === selectedState);
  const availableStates = manifest.length
    ? manifest.map((m) => m.state)
    : [
        "Iowa",
        "Minnesota",
        "Illinois",
        "Indiana",
        "Nebraska",
        "Missouri",
        "Ohio",
        "Kansas",
        "Oklahoma",
      ];
  const stateOptions = useMemo(
    () => availableStates.map((st) => ({ value: st, label: st })),
    [availableStates]
  );
  const availableSubtypes = currentEntry?.subtypes ?? ["H1", "H3"];

  const copyShareLink = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-page)] text-[var(--ink-primary)] lg:h-screen lg:overflow-hidden">
      {/* Unified Propenster Labs Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--surface-card)]/95 backdrop-blur-xs shrink-0">
        <div className="mx-auto flex flex-col gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <a
                href="https://propenster.me"
                target="_blank"
                rel="noopener noreferrer"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-[6px] bg-[#111827] text-sm font-bold text-white transition hover:opacity-85 dark:bg-[#f1f5f9] dark:text-[#0a0f1a]"
                title="Propenster Labs"
              >
                P
              </a>
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-x-3 min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-[var(--ink-primary)]">
                  Swine Flu Atlas
                </h1>
                <span
                  aria-hidden="true"
                  className="hidden h-3.5 w-px self-center bg-[var(--border-strong)] sm:inline-block"
                />
                <p className="truncate text-xs text-[var(--ink-muted)]">
                  U.S. Swine Influenza A (HA) · octoFLU + Nextstrain Augur
                </p>
              </div>
            </div>

            {/* Compact ThemeToggle on row 1 for mobile/tablet (<lg) */}
            <div className="lg:hidden shrink-0">
              <ThemeToggle />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <FilterSelect
              ariaLabel="Select U.S. state"
              prefix="State:"
              value={selectedState}
              options={stateOptions}
              onChange={setSelectedState}
              className="flex-1 min-w-[132px] sm:flex-none sm:w-[164px]"
            />

            {/* Concentric subtype switcher: 8px outer, 4px pad, 4px inner */}
            <div
              role="group"
              aria-label="Hemagglutinin subtype"
              className="inline-flex h-8 items-center rounded-lg border border-[var(--border-default)] bg-[var(--surface-subtle)] p-1 text-xs shrink-0"
            >
              {availableSubtypes.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubtype(s)}
                  className={`h-6 rounded-[4px] px-2.5 font-mono font-medium transition cursor-pointer ${
                    subtype === s
                      ? "bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={copyShareLink}
              className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
            >
              {copied ? (
                <>
                  <CheckIcon size={13} className="text-teal-700 dark:text-teal-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <LinkIcon size={13} className="text-[var(--ink-muted)]" />
                  <span>Share</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setChatOpen((o) => !o)}
              aria-pressed={chatOpen}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition cursor-pointer shrink-0 ${
                chatOpen
                  ? "border-teal-700/35 bg-teal-700/10 text-teal-900 hover:bg-teal-700/15 dark:border-teal-400/35 dark:bg-teal-400/15 dark:text-teal-200"
                  : "border-transparent bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-400 dark:text-slate-950 dark:hover:bg-teal-300"
              }`}
            >
              <PanelRightIcon size={14} />
              <span>{chatOpen ? "Hide AI" : "SPMS AI"}</span>
            </button>

            <div className="hidden lg:block">
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      {/* Responsive Split Workspace: vertical flow on phone/tablet, split workbench on desktop */}
      <div
        className={`flex-1 flex flex-col lg:grid lg:min-h-0 ${
          chatOpen ? "lg:grid-cols-[minmax(0,1fr)_390px]" : "lg:grid-cols-1"
        }`}
      >
        {/* Left: Unified Summary Strip + Native SVG Phylogeny */}
        <main className="flex flex-1 flex-col gap-4 p-4 sm:px-6 min-w-0 lg:min-h-0 lg:overflow-hidden">
          {/* Asymmetric Single-Surface Summary Ledger (replaces 4 identical KPI boxes) */}
          <section
            aria-label="Dataset summary"
            className="surface-card rounded-xl border px-4 py-3 sm:px-5 shrink-0"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xl font-semibold tracking-tight text-[var(--ink-primary)] tabular-nums">
                  {analytics ? analytics.totalGenomes.toLocaleString() : "—"}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  <span className="font-medium text-[var(--ink-primary)]">
                    {selectedState} {subtype}
                  </span>{" "}
                  HA sequences
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-default)] pt-2.5 text-xs sm:border-t-0 sm:pt-0">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--ink-muted)]">Dominant clade</span>
                  {analytics?.clades[0] ? (
                    <span className="inline-flex items-center gap-1.5 font-mono font-medium text-[var(--ink-primary)] tabular-nums">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: analytics.clades[0].color }}
                      />
                      <span>{analytics.clades[0].clade}</span>
                      <span className="text-teal-800 dark:text-teal-300">
                        {analytics.clades[0].pct.toFixed(1)}%
                      </span>
                    </span>
                  ) : (
                    <span className="font-mono text-[var(--ink-muted)]">—</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[var(--ink-muted)]">Date span</span>
                  <span className="font-mono font-medium text-[var(--ink-primary)] tabular-nums">
                    {analytics?.dateSpan ?? "—"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[var(--ink-muted)]">Updated</span>
                  <span className="font-mono text-[var(--ink-secondary)] tabular-nums">
                    {tree?.updated ?? "—"}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {loadingTree ? (
            <div className="surface-card flex h-[480px] items-center justify-center rounded-xl border text-xs text-[var(--ink-muted)] lg:h-auto lg:flex-1">
              Loading {selectedState} {subtype} phylogeny from Cloudflare R2…
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-600/30 bg-red-600/10 p-6 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200 lg:flex-1">
              {error}
            </div>
          ) : tree && analytics ? (
            <PhyloTree
              tree={tree}
              clades={analytics.clades}
              stateName={selectedState}
              subtype={subtype}
              selectedClade={selectedClade}
              onSelectClade={setSelectedClade}
              onClickTip={(tip) => {
                setChatOpen(true);
                setClickedTip(tip);
              }}
            />
          ) : null}
        </main>

        {/* Right (Desktop) / Below (Tablet & Phone): Collapsible SPMS AI Assistant */}
        {chatOpen && analytics && (
          <div className="border-t border-[var(--border-default)] lg:border-t-0 lg:min-h-0 lg:overflow-hidden">
            <AiAssistant
              analytics={analytics}
              clickedTip={clickedTip}
              onClearClickedTip={() => setClickedTip(null)}
              onHighlightClade={setSelectedClade}
              onClose={() => setChatOpen(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
