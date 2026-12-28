"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import FilterSelect from "@/components/FilterSelect";
import {
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  MinusIcon,
  PlusIcon,
  ResetIcon,
  SearchIcon,
} from "@/components/Icons";
import { useTheme } from "@/components/ThemeProvider";
import {
  CladeStat,
  ParsedTree,
  TreeNode,
  buildColorMap,
  treeToNewick,
  yearToColor,
} from "@/lib/auspice";

type LayoutMode = "rect" | "cladogram" | "radial";
type ColorMode = "clade" | "lineage" | "year" | "month" | "confidence";
type TipStyle = "dots" | "strain" | "accession";

const LAYOUT_OPTIONS = [
  { value: "rect", label: "Rectangular" },
  { value: "cladogram", label: "Cladogram" },
  { value: "radial", label: "Radial" },
] as const;

const COLOR_OPTIONS = [
  { value: "clade", label: "Clade" },
  { value: "lineage", label: "Lineage" },
  { value: "year", label: "Collection Year" },
  { value: "month", label: "Collection Month" },
  { value: "confidence", label: "Confidence" },
] as const;

const TIP_OPTIONS = [
  { value: "dots", label: "Dots" },
  { value: "strain", label: "Strain Labels" },
  { value: "accession", label: "Accessions" },
] as const;

type Props = {
  tree: ParsedTree;
  clades: CladeStat[];
  stateName: string;
  subtype: string;
  selectedClade: string | null;
  onSelectClade: (clade: string | null) => void;
  onClickTip: (tip: TreeNode) => void;
};

function confidenceToColor(c: number | null): string {
  if (c === null) return "#94a3b8";
  const t = Math.max(0, Math.min(1, c));
  if (t >= 0.9) return "#0f766e";
  if (t >= 0.75) return "#0284c7";
  if (t >= 0.5) return "#d97706";
  return "#dc2626";
}

export default function PhyloTree({
  tree,
  clades,
  stateName,
  subtype,
  selectedClade,
  onSelectClade,
  onClickTip,
}: Props) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [size, setSize] = useState({ w: 920, h: 520 });
  const [layout, setLayout] = useState<LayoutMode>("rect");
  const [colorBy, setColorBy] = useState<ColorMode>("clade");
  const [tipStyle, setTipStyle] = useState<TipStyle>("dots");
  const [selectedValue, setSelectedValue] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0 });
  const [hoverTip, setHoverTip] = useState<{
    tip: TreeNode;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (colorBy === "clade") setSelectedValue(selectedClade);
  }, [selectedClade, colorBy]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 100 && r.height > 100) {
        setSize({ w: Math.round(r.width), h: Math.round(r.height) });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [tree, layout]);

  const cladeColors = useMemo(() => {
    const map: Record<string, string> = {};
    clades.forEach((c) => (map[c.clade] = c.color));
    return map;
  }, [clades]);

  const lineageStats = useMemo(() => {
    const counts = new Map<string, number>();
    tree.leaves.forEach((l) =>
      counts.set(l.lineage, (counts.get(l.lineage) || 0) + 1)
    );
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const cmap = buildColorMap(sorted.map(([k]) => k));
    return sorted.map(([label, n]) => ({ label, n, color: cmap[label] }));
  }, [tree]);

  const yearStats = useMemo(() => {
    const counts = new Map<string, number>();
    tree.leaves.forEach((l) => {
      const y = l.year ? String(l.year) : "Unknown";
      counts.set(y, (counts.get(y) || 0) + 1);
    });
    const sorted = [...counts.entries()].sort((a, b) =>
      b[0].localeCompare(a[0])
    );
    return sorted.map(([label, n]) => ({
      label,
      n,
      color:
        label === "Unknown"
          ? "#94a3b8"
          : yearToColor(Number(label), tree.minYear, tree.maxYear),
    }));
  }, [tree]);

  const monthStats = useMemo(() => {
    const counts = new Map<string, number>();
    tree.leaves.forEach((l) =>
      counts.set(l.month, (counts.get(l.month) || 0) + 1)
    );
    const sorted = [...counts.entries()].sort((a, b) =>
      b[0].localeCompare(a[0])
    );
    const cmap = buildColorMap(sorted.map(([k]) => k));
    return sorted
      .slice(0, 14)
      .map(([label, n]) => ({ label, n, color: cmap[label] }));
  }, [tree]);

  const lineageColors = useMemo(
    () => Object.fromEntries(lineageStats.map((s) => [s.label, s.color])),
    [lineageStats]
  );
  const monthColors = useMemo(
    () => Object.fromEntries(monthStats.map((s) => [s.label, s.color])),
    [monthStats]
  );

  const legendItems = useMemo(() => {
    if (colorBy === "clade")
      return clades.map((c) => ({ label: c.clade, n: c.n, color: c.color }));
    if (colorBy === "lineage") return lineageStats;
    if (colorBy === "year") return yearStats;
    if (colorBy === "month") return monthStats;
    return [
      {
        label: "High (≥0.9)",
        n: tree.leaves.filter((l) => (l.confidence ?? -1) >= 0.9).length,
        color: "#0f766e",
      },
      {
        label: "Med (0.75–0.9)",
        n: tree.leaves.filter(
          (l) => (l.confidence ?? -1) >= 0.75 && (l.confidence ?? -1) < 0.9
        ).length,
        color: "#0284c7",
      },
      {
        label: "Low (<0.75)",
        n: tree.leaves.filter(
          (l) => l.confidence !== null && l.confidence < 0.75
        ).length,
        color: "#d97706",
      },
      {
        label: "N/A",
        n: tree.leaves.filter((l) => l.confidence === null).length,
        color: "#94a3b8",
      },
    ].filter((x) => x.n > 0);
  }, [colorBy, clades, lineageStats, yearStats, monthStats, tree.leaves]);

  const q = search.trim().toLowerCase();

  const valueOf = (n: TreeNode): string => {
    if (colorBy === "lineage") return n.lineage;
    if (colorBy === "year") return n.year ? String(n.year) : "Unknown";
    if (colorBy === "month") return n.month;
    return n.clade;
  };

  const neutralBranch = isDark ? "#334768" : "#cbd5e1";

  const colorOf = (n: TreeNode) => {
    if (
      !n.isLeaf &&
      (colorBy === "year" || colorBy === "month" || colorBy === "confidence")
    ) {
      return neutralBranch;
    }
    if (colorBy === "year")
      return yearToColor(n.year, tree.minYear, tree.maxYear);
    if (colorBy === "month") return monthColors[n.month] || "#64748b";
    if (colorBy === "lineage") return lineageColors[n.lineage] || "#64748b";
    if (colorBy === "confidence") return confidenceToColor(n.confidence);
    return cladeColors[n.clade] || "#64748b";
  };

  const isMatch = (n: TreeNode) => {
    if (selectedValue && colorBy !== "confidence") {
      if (n.isLeaf && valueOf(n) !== selectedValue) return false;
      if (!n.isLeaf && colorBy === "clade" && n.clade !== selectedValue)
        return false;
      if (!n.isLeaf && colorBy === "lineage" && n.lineage !== selectedValue)
        return false;
    }
    if (!q) return true;
    return (
      n.strain.toLowerCase().includes(q) ||
      n.accession.toLowerCase().includes(q) ||
      n.clade.toLowerCase().includes(q) ||
      n.lineage.toLowerCase().includes(q) ||
      n.month.toLowerCase().includes(q) ||
      (n.year !== null && String(n.year).includes(q))
    );
  };

  const handleSelectLegend = (label: string) => {
    if (colorBy === "confidence") return;
    const next = selectedValue === label ? null : label;
    setSelectedValue(next);
    if (colorBy === "clade") onSelectClade(next);
  };

  // Attach non-passive wheel listener so preventDefault never triggers passive listener warnings
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const clamped = Math.max(-120, Math.min(120, e.deltaY));
      const factor = Math.exp(-clamped * 0.0014);
      setZoom((prevZoom) => {
        const nextZoom = Math.max(0.5, Math.min(12, prevZoom * factor));
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const ratio = nextZoom / prevZoom;
        setPan((p) => ({
          x: mx - (mx - p.x) * ratio,
          y: my - (my - p.y) * ratio,
        }));
        return nextZoom;
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("[data-controls]")) return;
    setDragging(true);
    dragOrigin.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setPan({
      x: e.clientX - dragOrigin.current.x,
      y: e.clientY - dragOrigin.current.y,
    });
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    const blob = new Blob([svgRef.current.outerHTML], {
      type: "image/svg+xml",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `swiav_${stateName.replace(/\s+/g, "_")}_${subtype}.svg`;
    a.click();
  };

  const exportNewick = () => {
    const nwk = treeToNewick(tree.root) + ";\n";
    const blob = new Blob([nwk], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `swiav_${stateName.replace(/\s+/g, "_")}_${subtype}.nwk`;
    a.click();
  };

  const W = size.w;
  const H = size.h;
  const isCompactWidth = W < 640;
  const padL = isCompactWidth ? 16 : 178;
  const padR =
    tipStyle === "strain"
      ? isCompactWidth
        ? 110
        : 205
      : tipStyle === "accession"
        ? 90
        : 28;
  const padT = 20;
  const padB = 44;
  const plotW = Math.max(180, W - padL - padR);
  const plotH = Math.max(180, H - padT - padB);
  const leafCount = Math.max(1, tree.leaves.length);
  const tipRadius = leafCount > 250 ? 2.8 : leafCount > 120 ? 3.5 : 4.2;

  const xOf = (n: TreeNode) => {
    if (layout === "cladogram" && n.isLeaf) return padL + plotW;
    return padL + (n.div / tree.maxDiv) * plotW;
  };
  const yOf = (yIdx: number) =>
    padT + (yIdx / Math.max(1, leafCount - 1)) * plotH;

  const cx = isCompactWidth ? W * 0.5 : W * 0.56;
  const cy = H * 0.5;
  const R = Math.min(W * (isCompactWidth ? 0.38 : 0.36), H * 0.41);
  const angleOf = (yIdx: number) =>
    (yIdx / leafCount) * Math.PI * 2 - Math.PI / 2;
  const radOf = (div: number) => (div / tree.maxDiv) * R;

  const gridStroke = isDark ? "#1e293b" : "#e9eef4";
  const axisText = isDark ? "#8b9bb4" : "#5b697b";
  const axisTitle = isDark ? "#cbd5e1" : "#374151";
  const dotStroke = isDark ? "#111827" : "#ffffff";

  return (
    <section className="surface-card flex flex-col overflow-hidden rounded-xl border lg:flex-1 lg:min-h-0">
      {/* Header & Dynamic Legend */}
      <div className="border-b border-[var(--border-default)] px-4 py-3.5 sm:px-5 space-y-3 shrink-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold tracking-tight text-[var(--ink-primary)] sm:text-base">
              Phylogenetic Tree — {stateName} {subtype} (HA Segment)
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex-1 sm:flex-none">
              <SearchIcon
                size={13}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter accession, strain, clade…"
                aria-label="Filter isolates on tree"
                className="h-8 w-full rounded-lg border border-[var(--border-default)] bg-[var(--surface-page)] pl-8 pr-2.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-700 focus:outline-none dark:focus:border-teal-400 sm:w-44 lg:w-56"
              />
            </div>

            <button
              type="button"
              onClick={exportSvg}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <DownloadIcon size={13} className="text-[var(--ink-muted)]" />
              <span>SVG</span>
            </button>
            <button
              type="button"
              onClick={exportNewick}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <DownloadIcon size={13} className="text-[var(--ink-muted)]" />
              <span>.nwk</span>
            </button>
          </div>
        </div>

        {/* Non-pill legend chips with square swatch + check mark on active */}
        <div className="flex flex-wrap items-center gap-1.5">
          {legendItems.map((item) => {
            const isSel = selectedValue === item.label;
            const dimmed = selectedValue !== null && !isSel;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleSelectLegend(item.label)}
                aria-pressed={isSel}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                  isSel
                    ? "border-[var(--ink-primary)] bg-[var(--surface-hover)] text-[var(--ink-primary)]"
                    : "border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                } ${dimmed ? "opacity-45" : "opacity-100"}`}
                title={`Click to isolate ${item.label}`}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-mono">{item.label}</span>
                <span className="font-mono text-[var(--ink-muted)] tabular-nums">
                  ({item.n})
                </span>
                {isSel && (
                  <CheckIcon
                    size={11}
                    className="text-teal-700 dark:text-teal-300"
                  />
                )}
              </button>
            );
          })}
          {selectedValue && (
            <button
              type="button"
              onClick={() => {
                setSelectedValue(null);
                onSelectClade(null);
              }}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <span>Clear</span>
              <CloseIcon size={11} />
            </button>
          )}
        </div>
      </div>

      {/* Inline controls bar on compact widths (<640px) so floating drawer never obscures the tree */}
      <div className="grid grid-cols-2 gap-2 border-b border-[var(--border-default)] bg-[var(--surface-page)]/60 p-3 sm:hidden">
        <FilterSelect
          ariaLabel="Tree layout"
          value={layout}
          options={LAYOUT_OPTIONS}
          onChange={setLayout}
          compact
        />
        <FilterSelect
          ariaLabel="Color tips by"
          value={colorBy}
          options={COLOR_OPTIONS}
          onChange={(val) => {
            setColorBy(val);
            setSelectedValue(null);
            onSelectClade(null);
          }}
          compact
        />
        <FilterSelect
          ariaLabel="Tip display style"
          value={tipStyle}
          options={TIP_OPTIONS}
          onChange={setTipStyle}
          compact
        />
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(12, z * 1.15))}
            className="inline-flex h-7 flex-1 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <PlusIcon size={13} />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.5, z * 0.87))}
            className="inline-flex h-7 flex-1 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <MinusIcon size={13} />
          </button>
          <button
            type="button"
            aria-label="Reset view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="inline-flex h-7 flex-1 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <ResetIcon size={13} />
          </button>
        </div>
      </div>

      {/* Tree Viewport */}
      <div
        ref={viewportRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
        className={`relative h-[460px] sm:h-[520px] lg:h-auto lg:flex-1 overflow-hidden bg-[var(--surface-card)] select-none ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Desktop & Tablet floating control card */}
        <div
          data-controls="true"
          className="hidden sm:flex absolute top-3.5 left-3.5 z-10 w-40 flex-col gap-2.5 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)]/95 p-2.5 shadow-sm backdrop-blur-xs text-xs"
        >
          <div className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Layout
            </span>
            <FilterSelect
              ariaLabel="Tree layout"
              value={layout}
              options={LAYOUT_OPTIONS}
              onChange={setLayout}
              compact
            />
          </div>
          <div className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Color By
            </span>
            <FilterSelect
              ariaLabel="Color tips by"
              value={colorBy}
              options={COLOR_OPTIONS}
              onChange={(val) => {
                setColorBy(val);
                setSelectedValue(null);
                onSelectClade(null);
              }}
              compact
            />
          </div>
          <div className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Tip Style
            </span>
            <FilterSelect
              ariaLabel="Tip display style"
              value={tipStyle}
              options={TIP_OPTIONS}
              onChange={setTipStyle}
              compact
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(12, z * 1.15))}
              className="inline-flex h-7 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <PlusIcon size={13} />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.5, z * 0.87))}
              className="inline-flex h-7 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <MinusIcon size={13} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-subtle)] text-[11px] font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <ResetIcon size={12} />
            <span>Reset View</span>
          </button>
        </div>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-full w-full"
        >
          <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
            {layout === "radial" ? (
              <>
                {[0.25, 0.5, 0.75, 1].map((frac) => (
                  <circle
                    key={frac}
                    cx={cx}
                    cy={cy}
                    r={R * frac}
                    fill="none"
                    stroke={gridStroke}
                    strokeWidth={1}
                  />
                ))}
                {tree.nodes.map((n) => {
                  if (!n.parent) return null;
                  const a = angleOf(n.yIdx);
                  const pa = angleOf(n.parent.yIdx);
                  const r1 = radOf(n.parent.div);
                  const r2 = radOf(n.div);
                  const px = cx + r1 * Math.cos(pa);
                  const py = cy + r1 * Math.sin(pa);
                  const x1 = cx + r1 * Math.cos(a);
                  const y1 = cy + r1 * Math.sin(a);
                  const x2 = cx + r2 * Math.cos(a);
                  const y2 = cy + r2 * Math.sin(a);
                  const hit = isMatch(n);
                  const sweep = a > pa ? 1 : 0;
                  return (
                    <path
                      key={n.id}
                      d={`M ${px} ${py} A ${r1} ${r1} 0 0 ${sweep} ${x1} ${y1} L ${x2} ${y2}`}
                      fill="none"
                      stroke={colorOf(n)}
                      strokeWidth={hit ? 1.5 : 0.9}
                      opacity={hit ? 0.9 : 0.14}
                    />
                  );
                })}
                {tree.leaves.map((l) => {
                  const a = angleOf(l.yIdx);
                  const r = radOf(l.div);
                  const lx = cx + r * Math.cos(a);
                  const ly = cy + r * Math.sin(a);
                  const hit = isMatch(l);
                  const deg = (a * 180) / Math.PI;
                  const flip = deg > 90 || deg < -90;
                  const labelText =
                    tipStyle === "accession" ? l.accession : l.strain;
                  const labelSize =
                    leafCount > 250 ? 6.5 : leafCount > 120 ? 8 : 9.5;
                  return (
                    <g
                      key={l.id}
                      className="cursor-pointer"
                      opacity={hit ? 1 : 0.16}
                      onMouseMove={(e) =>
                        setHoverTip({ tip: l, x: e.clientX, y: e.clientY })
                      }
                      onMouseLeave={() => setHoverTip(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onClickTip(l);
                      }}
                    >
                      {tipStyle === "dots" ? (
                        <circle
                          cx={lx}
                          cy={ly}
                          r={
                            hit
                              ? q
                                ? tipRadius + 1.2
                                : tipRadius
                              : Math.max(1.8, tipRadius - 1.2)
                          }
                          fill={colorOf(l)}
                          stroke={dotStroke}
                          strokeWidth={0.9}
                        />
                      ) : (
                        <text
                          x={lx}
                          y={ly}
                          dx={flip ? -4 : 4}
                          dy="0.32em"
                          fontSize={labelSize}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          fontWeight={hit && q ? 700 : 500}
                          fill={colorOf(l)}
                          textAnchor={flip ? "end" : "start"}
                          transform={`rotate(${flip ? deg + 180 : deg}, ${lx}, ${ly})`}
                        >
                          {labelText}
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            ) : (
              <>
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const x = padL + frac * plotW;
                  return (
                    <g key={frac}>
                      <line
                        x1={x}
                        x2={x}
                        y1={padT}
                        y2={padT + plotH}
                        stroke={gridStroke}
                        strokeWidth={1}
                      />
                      <text
                        x={x}
                        y={padT + plotH + 17}
                        textAnchor="middle"
                        fontSize={11}
                        fill={axisText}
                        className="font-mono"
                      >
                        {(frac * tree.maxDiv).toFixed(3)}
                      </text>
                    </g>
                  );
                })}
                <text
                  x={padL + plotW / 2}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={500}
                  fill={axisTitle}
                >
                  Divergence (substitutions / site)
                </text>

                {tree.nodes.map((n) => {
                  if (!n.parent) return null;
                  const x1 = xOf(n.parent);
                  const y1 = yOf(n.parent.yIdx);
                  const x2 = xOf(n);
                  const y2 = yOf(n.yIdx);
                  const hit = isMatch(n);
                  return (
                    <path
                      key={n.id}
                      d={`M ${x1} ${y1} L ${x1} ${y2} L ${x2} ${y2}`}
                      fill="none"
                      stroke={colorOf(n)}
                      strokeWidth={hit ? 1.5 : 0.9}
                      opacity={hit ? 0.9 : 0.14}
                    />
                  );
                })}

                {tree.leaves.map((l) => {
                  const hit = isMatch(l);
                  const lx = xOf(l);
                  const ly = yOf(l.yIdx);
                  const labelText =
                    tipStyle === "accession" ? l.accession : l.strain;
                  const labelSize =
                    leafCount > 350 ? 6 : leafCount > 180 ? 7.5 : 9.5;
                  return (
                    <g
                      key={l.id}
                      className="cursor-pointer"
                      opacity={hit ? 1 : 0.16}
                      onMouseMove={(e) =>
                        setHoverTip({ tip: l, x: e.clientX, y: e.clientY })
                      }
                      onMouseLeave={() => setHoverTip(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onClickTip(l);
                      }}
                    >
                      {tipStyle === "dots" ? (
                        <circle
                          cx={lx}
                          cy={ly}
                          r={
                            hit
                              ? q
                                ? tipRadius + 1.2
                                : tipRadius
                              : Math.max(1.8, tipRadius - 1.2)
                          }
                          fill={colorOf(l)}
                          stroke={dotStroke}
                          strokeWidth={0.9}
                        />
                      ) : (
                        <text
                          x={lx + 4}
                          y={ly}
                          dy="0.32em"
                          fontSize={labelSize}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          fontWeight={hit && q ? 700 : 500}
                          fill={colorOf(l)}
                        >
                          {labelText}
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            )}
          </g>
        </svg>

        {hoverTip && (
          <div
            style={{
              left: Math.min(
                typeof window !== "undefined" ? window.innerWidth - 310 : 800,
                hoverTip.x + 14
              ),
              top: Math.min(
                typeof window !== "undefined" ? window.innerHeight - 175 : 500,
                hoverTip.y + 14
              ),
            }}
            className="pointer-events-none fixed z-50 max-w-[295px] rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2.5 text-xs leading-relaxed text-[var(--ink-primary)] shadow-md"
          >
            <div className="mb-1.5 break-all font-mono font-semibold text-teal-800 dark:text-teal-300">
              {hoverTip.tip.strain}
            </div>
            <div className="space-y-0.5 text-[var(--ink-secondary)]">
              <div className="flex justify-between gap-4">
                <span className="text-[var(--ink-muted)]">Accession</span>
                <span className="font-mono font-medium text-[var(--ink-primary)]">
                  {hoverTip.tip.accession}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--ink-muted)]">Clade</span>
                <span className="font-mono font-medium text-[var(--ink-primary)]">
                  {hoverTip.tip.clade}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--ink-muted)]">Lineage</span>
                <span className="font-medium text-[var(--ink-primary)]">
                  {hoverTip.tip.lineage}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--ink-muted)]">Collected</span>
                <span className="font-mono text-[var(--ink-primary)]">
                  {hoverTip.tip.date || "Unknown"}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--ink-muted)]">Divergence</span>
                <span className="font-mono font-medium text-[var(--ink-primary)]">
                  {hoverTip.tip.div.toFixed(5)}
                </span>
              </div>
            </div>
            <div className="mt-2 border-t border-[var(--border-default)] pt-1.5 text-[11px] text-teal-800 dark:text-teal-300">
              Click tip to inspect isolate in SPMS AI
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
