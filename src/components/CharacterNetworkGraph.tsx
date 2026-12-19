import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Tag,
  Network,
  ArrowUpRight,
  X,
  Shuffle,
  Info,
} from "lucide-react";
import { CharacterAffiliation, ConanCharacter, ImageLibraryItem } from "../types";
import { Language } from "../lib/i18n";
import { resolveImageKey } from "../utils";
import {
  CHARACTER_RELATIONSHIPS,
  CharacterRelationship,
  RELATION_TYPE_META,
  RelationType,
} from "../lib/characterNetwork";

interface CharacterNetworkGraphProps {
  characters: ConanCharacter[];
  imageLibrary?: ImageLibraryItem[];
  language: Language;
  phoneMode: boolean;
  affiliationFilter: "all" | CharacterAffiliation;
  searchQuery: string;
  onOpenCharacterProfile: (character: ConanCharacter) => void;
}

interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  character: ConanCharacter;
  portraitUrl: string;
  initials: string;
  degree: number;
  matchesFilter: boolean;
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  id: string;
  rel: CharacterRelationship;
}

const ALL_RELATION_KEYS: RelationType[] = [
  "alliance",
  "rivalry",
  "friendly_rival",
  "secret",
  "organization",
];

function getInitials(nameEn: string): string {
  return (
    nameEn
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "DC"
  );
}

export default function CharacterNetworkGraph({
  characters,
  imageLibrary,
  language,
  phoneMode,
  affiliationFilter,
  searchQuery,
  onOpenCharacterProfile,
}: CharacterNetworkGraphProps) {
  const isAr = language === "ar";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null);

  const [dimensions, setDimensions] = useState({ width: 920, height: phoneMode ? 430 : 580 });
  const [relationFilter, setRelationFilter] = useState<"all" | RelationType>("all");
  const [showLabels, setShowLabels] = useState(true);
  const [showEdgeLabels, setShowEdgeLabels] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>("conan-edogawa");
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [reheatKey, setReheatKey] = useState(0);

  // Build available nodes & valid relationships matching the live character roster
  const { baseNodes, validLinks, relationCounts } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const charById = new Map<string, ConanCharacter>();
    characters.forEach((c) => charById.set(c.id, c));

    const allValidRels = CHARACTER_RELATIONSHIPS.filter(
      (r) => charById.has(r.source) && charById.has(r.target)
    );

    const counts: Record<RelationType, number> = {
      alliance: 0,
      rivalry: 0,
      friendly_rival: 0,
      secret: 0,
      organization: 0,
    };
    for (const r of allValidRels) {
      counts[r.type] += 1;
    }

    const filteredRels =
      relationFilter === "all"
        ? allValidRels
        : allValidRels.filter((r) => r.type === relationFilter);

    const degreeMap = new Map<string, number>();
    for (const r of filteredRels) {
      degreeMap.set(r.source, (degreeMap.get(r.source) ?? 0) + 1);
      degreeMap.set(r.target, (degreeMap.get(r.target) ?? 0) + 1);
    }

    const nodes: GraphNode[] = characters.map((char) => {
      const affMatch = affiliationFilter === "all" || char.affiliation === affiliationFilter;
      const searchMatch =
        !q ||
        `${char.nameAr} ${char.nameEn} ${char.aliasAr} ${char.aliasEn} ${char.roleAr} ${char.roleEn}`
          .toLowerCase()
          .includes(q);
      return {
        id: char.id,
        character: char,
        portraitUrl: resolveImageKey(char.portraitImage, imageLibrary) || "",
        initials: getInitials(char.nameEn),
        degree: degreeMap.get(char.id) ?? 0,
        matchesFilter: affMatch && searchMatch,
      };
    });

    const nodeIdsWithEdges = new Set<string>();
    filteredRels.forEach((r) => {
      nodeIdsWithEdges.add(r.source);
      nodeIdsWithEdges.add(r.target);
    });

    const activeNodes =
      relationFilter === "all"
        ? nodes
        : nodes.filter((n) => nodeIdsWithEdges.has(n.id));

    const links: GraphLink[] = filteredRels.map((rel) => ({
      id: rel.id,
      source: rel.source,
      target: rel.target,
      rel,
    }));

    return {
      baseNodes: activeNodes,
      validLinks: links,
      relationCounts: counts,
    };
  }, [characters, imageLibrary, relationFilter, affiliationFilter, searchQuery]);

  // Ensure selected node still exists after filter change
  useEffect(() => {
    if (selectedNodeId && !baseNodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(baseNodes[0]?.id ?? null);
    }
  }, [baseNodes, selectedNodeId]);

  // ResizeObserver so D3 SVG seamlessly adapts to phoneMode & screen width changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setDimensions({
          width: Math.max(300, Math.round(rect.width)),
          height: phoneMode ? 430 : rect.width < 640 ? 460 : 580,
        });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phoneMode]);

  // Track refs for highlight updates without rebuilding the simulation
  const highlightStateRef = useRef({
    selectedNodeId,
    hoveredNodeId,
    selectedLinkId,
    showLabels,
    showEdgeLabels,
  });
  highlightStateRef.current = {
    selectedNodeId,
    hoveredNodeId,
    selectedLinkId,
    showLabels,
    showEdgeLabels,
  };

  // Helper to apply focus highlighting onto existing D3 selection
  const applyHighlighting = () => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    const {
      selectedNodeId: selId,
      hoveredNodeId: hovId,
      selectedLinkId: selLinkId,
      showLabels: lblOn,
      showEdgeLabels: edgeLblOn,
    } = highlightStateRef.current;

    const focusId = hovId ?? selId;
    const neighborIds = new Set<string>();
    const connectedLinkIds = new Set<string>();

    const getEndpointId = (endpoint: string | number | GraphNode): string =>
      typeof endpoint === "object" && endpoint !== null ? endpoint.id : String(endpoint);

    if (focusId) {
      neighborIds.add(focusId);
      validLinks.forEach((l) => {
        const sId = getEndpointId(l.source);
        const tId = getEndpointId(l.target);
        if (sId === focusId || tId === focusId) {
          neighborIds.add(sId);
          neighborIds.add(tId);
          connectedLinkIds.add(l.id);
        }
      });
    }

    const filterActive = affiliationFilter !== "all" || searchQuery.trim().length > 0;

    svg
      .selectAll<SVGLineElement, GraphLink>("line.net-link")
      .transition()
      .duration(180)
      .attr("stroke-opacity", (d) => {
        if (selLinkId === d.id) return 1;
        if (focusId) return connectedLinkIds.has(d.id) ? 0.92 : 0.12;
        if (filterActive) {
          const sMatch = baseNodes.find((n) => n.id === getEndpointId(d.source))?.matchesFilter;
          const tMatch = baseNodes.find((n) => n.id === getEndpointId(d.target))?.matchesFilter;
          return sMatch || tMatch ? 0.78 : 0.14;
        }
        return 0.62;
      })
      .attr("stroke-width", (d) => {
        const base = d.rel.strength === 3 ? 2.6 : d.rel.strength === 2 ? 1.9 : 1.3;
        if (selLinkId === d.id) return base + 2;
        if (focusId && connectedLinkIds.has(d.id)) return base + 0.9;
        return base;
      });

    svg
      .selectAll<SVGTextElement, GraphLink>("text.net-edge-label")
      .transition()
      .duration(160)
      .attr("opacity", (d) => {
        if (selLinkId === d.id) return 1;
        if (focusId && connectedLinkIds.has(d.id)) return 0.95;
        return edgeLblOn ? 0.72 : 0;
      });

    svg
      .selectAll<SVGGElement, GraphNode>("g.net-node")
      .transition()
      .duration(180)
      .attr("opacity", (d) => {
        if (selLinkId) {
          const activeRel = validLinks.find((l) => l.id === selLinkId);
          if (activeRel) {
            const sId = getEndpointId(activeRel.source);
            const tId = getEndpointId(activeRel.target);
            return d.id === sId || d.id === tId ? 1 : 0.22;
          }
        }
        if (focusId) return neighborIds.has(d.id) ? 1 : 0.2;
        if (filterActive) return d.matchesFilter ? 1 : 0.22;
        return 1;
      });

    svg
      .selectAll<SVGCircleElement, GraphNode>("circle.net-ring")
      .attr("stroke-width", (d) => (d.id === selId || d.id === hovId ? 4 : 2.5))
      .attr("filter", (d) => (d.id === selId || d.id === hovId ? "url(#nodeGlow)" : null));

    svg
      .selectAll<SVGTextElement, GraphNode>("text.net-node-label")
      .attr("opacity", (d) => {
        if (!lblOn && d.id !== selId && d.id !== hovId) return 0;
        return 1;
      });
  };

  // Build & run the D3 force simulation
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const { width, height } = dimensions;
    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();

    const defs = svg.append("defs");

    // Soft glow filter for focused nodes
    const glow = defs
      .append("filter")
      .attr("id", "nodeGlow")
      .attr("x", "-60%")
      .attr("y", "-60%")
      .attr("width", "220%")
      .attr("height", "220%");
    glow.append("feGaussianBlur").attr("stdDeviation", "4").attr("result", "blur");
    const merge = glow.append("feMerge");
    merge.append("feMergeNode").attr("in", "blur");
    merge.append("feMergeNode").attr("in", "SourceGraphic");

    // Per-node circular clipPaths for portraits
    const getRadius = (d: GraphNode) => {
      if (d.character.featured) return phoneMode ? 28 : 34;
      return phoneMode ? 21 + Math.min(d.degree, 4) * 1.1 : 23 + Math.min(d.degree, 5) * 1.6;
    };

    // Clone nodes & links so D3 mutation never touches React state
    const nodes: GraphNode[] = baseNodes.map((n, idx) => {
      const angle = (idx / Math.max(1, baseNodes.length)) * Math.PI * 2;
      const spread = Math.min(width, height) * 0.34;
      return {
        ...n,
        x: width / 2 + Math.cos(angle) * spread,
        y: height / 2 + Math.sin(angle) * spread,
      };
    });

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const links: GraphLink[] = validLinks
      .filter((l) => nodeById.has(l.rel.source) && nodeById.has(l.rel.target))
      .map((l) => ({
        id: l.id,
        rel: l.rel,
        source: l.rel.source,
        target: l.rel.target,
      }));

    nodes.forEach((n) => {
      const r = getRadius(n) - 3;
      defs
        .append("clipPath")
        .attr("id", `clip-${n.id}`)
        .append("circle")
        .attr("r", r)
        .attr("cx", 0)
        .attr("cy", 0);
    });

    // Zoom & pan stage
    const stage = svg.append("g").attr("class", "net-stage");

    const zoomBehavior = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.45, 2.4])
      .on("zoom", (event) => {
        stage.attr("transform", event.transform.toString());
      });

    svg.call(zoomBehavior);
    // Double-click background resets zoom smoothly
    svg.on("dblclick.zoom", () => {
      svg.transition().duration(320).call(zoomBehavior.transform, d3.zoomIdentity);
    });
    // Click empty background clears selected edge
    svg.on("click", (event) => {
      if (event.target === svgEl) {
        setSelectedLinkId(null);
      }
    });
    zoomBehaviorRef.current = zoomBehavior;

    // Edges layer
    const linkGroup = stage
      .append("g")
      .attr("class", "net-links")
      .selectAll<SVGLineElement, GraphLink>("line")
      .data(links)
      .join("line")
      .attr("class", "net-link")
      .attr("stroke", (d) => RELATION_TYPE_META[d.rel.type].color)
      .attr("stroke-linecap", "round")
      .attr("stroke-dasharray", (d) => RELATION_TYPE_META[d.rel.type].strokeDash ?? null)
      .attr("stroke-width", (d) => (d.rel.strength === 3 ? 2.6 : d.rel.strength === 2 ? 1.9 : 1.3))
      .attr("stroke-opacity", 0.62)
      .style("cursor", "pointer")
      .on("click", (event, d) => {
        event.stopPropagation();
        setSelectedLinkId((prev) => (prev === d.id ? null : d.id));
      });

    // Edge label layer
    const edgeLabels = stage
      .append("g")
      .attr("class", "net-edge-labels")
      .selectAll<SVGTextElement, GraphLink>("text")
      .data(links)
      .join("text")
      .attr("class", "net-edge-label")
      .attr("text-anchor", "middle")
      .attr("dy", -5)
      .attr("font-size", 10)
      .attr("font-weight", 700)
      .attr("fill", (d) => RELATION_TYPE_META[d.rel.type].color)
      .attr("stroke", "#05070e")
      .attr("stroke-width", 3)
      .attr("paint-order", "stroke fill")
      .attr("pointer-events", "none")
      .attr("opacity", 0)
      .text((d) => (isAr ? d.rel.labelAr : d.rel.labelEn));

    // Nodes layer
    const nodeGroup = stage
      .append("g")
      .attr("class", "net-nodes")
      .selectAll<SVGGElement, GraphNode>("g")
      .data(nodes)
      .join("g")
      .attr("class", "net-node")
      .style("cursor", "grab")
      .on("mouseenter", (_, d) => setHoveredNodeId(d.id))
      .on("mouseleave", () => setHoveredNodeId(null))
      .on("click", (event, d) => {
        event.stopPropagation();
        setSelectedLinkId(null);
        setSelectedNodeId(d.id);
      });

    // Outer ambient ring
    nodeGroup
      .append("circle")
      .attr("class", "net-ring")
      .attr("r", (d) => getRadius(d))
      .attr("fill", "#0b101d")
      .attr("stroke", (d) => d.character.accentColor)
      .attr("stroke-width", 2.5);

    // Portrait image or monogram initials
    nodeGroup.each(function (d) {
      const g = d3.select(this);
      const r = getRadius(d) - 3;

      if (d.portraitUrl) {
        g.append("circle")
          .attr("r", r)
          .attr("fill", `${d.character.accentColor}30`);
        g.append("image")
          .attr("href", d.portraitUrl)
          .attr("x", -r)
          .attr("y", -r)
          .attr("width", r * 2)
          .attr("height", r * 2)
          .attr("preserveAspectRatio", "xMidYMin slice")
          .attr("clip-path", `url(#clip-${d.id})`);
      } else {
        g.append("circle")
          .attr("r", r)
          .attr("fill", `${d.character.accentColor}38`);
        g.append("text")
          .attr("text-anchor", "middle")
          .attr("dominant-baseline", "central")
          .attr("font-size", d.character.featured ? 15 : 12)
          .attr("font-weight", 800)
          .attr("fill", "#f8fafc")
          .attr("pointer-events", "none")
          .text(d.initials);
      }
    });

    // Name pill below node
    nodeGroup
      .append("text")
      .attr("class", "net-node-label")
      .attr("text-anchor", "middle")
      .attr("y", (d) => getRadius(d) + 15)
      .attr("font-size", phoneMode ? 11 : 12)
      .attr("font-weight", 700)
      .attr("fill", "#f1f5f9")
      .attr("stroke", "#05070e")
      .attr("stroke-width", 3.5)
      .attr("paint-order", "stroke fill")
      .attr("pointer-events", "none")
      .text((d) => {
        const raw = isAr ? d.character.nameAr : d.character.nameEn;
        return raw.split("(")[0].trim();
      });

    // Force simulation
    const linkDist = phoneMode ? 105 : 140;
    const simulation = d3
      .forceSimulation<GraphNode>(nodes)
      .force(
        "link",
        d3
          .forceLink<GraphNode, GraphLink>(links)
          .id((d) => d.id)
          .distance((d) => (d.rel.strength === 3 ? linkDist * 0.85 : linkDist * 1.12))
          .strength((d) => (d.rel.strength === 3 ? 0.52 : 0.28))
      )
      .force("charge", d3.forceManyBody().strength(phoneMode ? -420 : -620))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force(
        "collide",
        d3.forceCollide<GraphNode>().radius((d) => getRadius(d) + (phoneMode ? 22 : 28))
      )
      .force("x", d3.forceX(width / 2).strength(0.06))
      .force("y", d3.forceY(height / 2).strength(0.06));

    simulationRef.current = simulation;

    // Drag handlers
    const drag = d3
      .drag<SVGGElement, GraphNode>()
      .on("start", (event, d) => {
        if (!event.active) simulation.alphaTarget(0.28).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on("drag", (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on("end", (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });

    nodeGroup.call(drag);

    simulation.on("tick", () => {
      linkGroup
        .attr("x1", (d) => (d.source as GraphNode).x ?? 0)
        .attr("y1", (d) => (d.source as GraphNode).y ?? 0)
        .attr("x2", (d) => (d.target as GraphNode).x ?? 0)
        .attr("y2", (d) => (d.target as GraphNode).y ?? 0);

      edgeLabels
        .attr("x", (d) => (((d.source as GraphNode).x ?? 0) + ((d.target as GraphNode).x ?? 0)) / 2)
        .attr("y", (d) => (((d.source as GraphNode).y ?? 0) + ((d.target as GraphNode).y ?? 0)) / 2);

      nodeGroup.attr("transform", (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    });

    // Apply initial highlight state immediately
    applyHighlighting();

    return () => {
      simulation.stop();
      simulationRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseNodes, validLinks, dimensions.width, dimensions.height, isAr, phoneMode, reheatKey]);

  // Re-run highlight styling smoothly when selection/hover/filters change
  useEffect(() => {
    applyHighlighting();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId, hoveredNodeId, selectedLinkId, showLabels, showEdgeLabels, affiliationFilter, searchQuery]);

  const handleZoom = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(220)
      .call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleResetView = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(300)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
  };

  const selectedNode = useMemo(
    () => baseNodes.find((n) => n.id === selectedNodeId) ?? null,
    [baseNodes, selectedNodeId]
  );

  const selectedConnections = useMemo(() => {
    if (!selectedNodeId) return [];
    return validLinks
      .filter((l) => l.rel.source === selectedNodeId || l.rel.target === selectedNodeId)
      .map((l) => {
        const otherId = l.rel.source === selectedNodeId ? l.rel.target : l.rel.source;
        const other = characters.find((c) => c.id === otherId);
        return other ? { rel: l.rel, other } : null;
      })
      .filter((item): item is { rel: CharacterRelationship; other: ConanCharacter } => item !== null);
  }, [selectedNodeId, validLinks, characters]);

  const activeEdgeObj = useMemo(() => {
    if (!selectedLinkId) return null;
    const found = validLinks.find((l) => l.id === selectedLinkId);
    if (!found) return null;
    const src = characters.find((c) => c.id === found.rel.source);
    const tgt = characters.find((c) => c.id === found.rel.target);
    if (!src || !tgt) return null;
    return { rel: found.rel, src, tgt };
  }, [selectedLinkId, validLinks, characters]);

  return (
    <div className="space-y-4 fade-up">
      {/* Relationship Type Filter Bar */}
      <div className="glass-surface border border-white/12 rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5 sm:pb-0">
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setRelationFilter("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border transition-all ${
              relationFilter === "all"
                ? "glass-btn-active text-white border-red-400/60"
                : "bg-white/5 text-slate-300 border-white/10 hover:text-white hover:border-white/25"
            }`}
          >
            {isAr ? "جميع الروابط" : "All Bonds"}{" "}
            <span className="font-mono opacity-80 ms-1">
              {Object.values(relationCounts).reduce((a, b) => a + b, 0)}
            </span>
          </button>

          {ALL_RELATION_KEYS.map((key) => {
            const meta = RELATION_TYPE_META[key];
            const isActive = relationFilter === key;
            return (
              <button
                key={key}
                type="button"
                data-sfx="tab"
                onClick={() => setRelationFilter((prev) => (prev === key ? "all" : key))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border transition-all ${
                  isActive
                    ? `${meta.pillClass} shadow-sm`
                    : "bg-white/5 text-slate-300 border-white/10 hover:text-white hover:border-white/25"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{isAr ? meta.labelAr : meta.labelEn}</span>
                <span className="font-mono opacity-75">{relationCounts[key]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-sfx="click"
            onClick={() => setShowLabels((v) => !v)}
            title={isAr ? "إظهار/إخفاء الأسماء" : "Toggle character labels"}
            className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border cursor-pointer transition-colors ${
              showLabels
                ? "bg-white/12 text-white border-white/25"
                : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isAr ? "الأسماء" : "Names"}</span>
          </button>

          <button
            type="button"
            data-sfx="click"
            onClick={() => setShowEdgeLabels((v) => !v)}
            title={isAr ? "إظهار/إخفاء وصف الروابط" : "Toggle bond labels"}
            className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 border cursor-pointer transition-colors ${
              showEdgeLabels
                ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
                : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isAr ? "الروابط" : "Links"}</span>
          </button>
        </div>
      </div>

      {/* Graph Canvas + Inspector Panel */}
      <div
        className={`grid gap-4 items-stretch ${
          phoneMode ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-12"
        }`}
      >
        {/* Interactive D3 SVG Canvas */}
        <div
          ref={containerRef}
          className={`relative overflow-hidden rounded-3xl border border-white/15 bg-[#060912] ${
            phoneMode ? "" : "xl:col-span-8"
          }`}
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% 45%, rgba(220, 38, 38, 0.11) 0%, rgba(14, 165, 233, 0.06) 38%, rgba(6, 9, 18, 1) 75%), radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 26px 26px",
          }}
        >
          {/* Floating Zoom & Layout Toolbar */}
          <div className="absolute top-3 end-3 z-20 flex flex-col gap-1.5">
            <button
              type="button"
              data-sfx="click"
              onClick={() => handleZoom(1.25)}
              aria-label={isAr ? "تكبير" : "Zoom in"}
              className="w-9 h-9 rounded-xl glass-surface border border-white/15 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-sfx="click"
              onClick={() => handleZoom(0.8)}
              aria-label={isAr ? "تصغير" : "Zoom out"}
              className="w-9 h-9 rounded-xl glass-surface border border-white/15 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-sfx="click"
              onClick={handleResetView}
              aria-label={isAr ? "إعادة ضبط العرض" : "Reset zoom"}
              className="w-9 h-9 rounded-xl glass-surface border border-white/15 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-sfx="click"
              onClick={() => setReheatKey((k) => k + 1)}
              aria-label={isAr ? "إعادة ترتيب العقد" : "Shuffle network layout"}
              title={isAr ? "إعادة ترتيب الشبكة" : "Re-layout graph"}
              className="w-9 h-9 rounded-xl glass-surface border border-white/15 text-amber-300 hover:text-amber-200 flex items-center justify-center cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
            </button>
          </div>

          {/* Subtle Hint Chip */}
          <div className="absolute bottom-3 start-3 z-20 pointer-events-none px-3 py-1.5 rounded-xl bg-black/65 border border-white/12 text-[11px] text-slate-300 flex items-center gap-1.5 backdrop-blur-md">
            <Info className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>
              {isAr
                ? "اسحب أي شخصية أو اضغط على خط علاقة لاكتشاف التفاصيل"
                : "Drag nodes, scroll to zoom, or click any edge to inspect bonds"}
            </span>
          </div>

          <svg
            ref={svgRef}
            width={dimensions.width}
            height={dimensions.height}
            viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
            className="block w-full touch-none select-none"
            role="img"
            aria-label={
              isAr
                ? "مخطط علاقات وتحالفات شخصيات المحقق كونان"
                : "Interactive Detective Conan character relationship network graph"
            }
          />
        </div>

        {/* Side Relationship Inspector Panel */}
        <aside
          className={`glass-surface border border-white/12 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4 ${
            phoneMode ? "" : "xl:col-span-4 max-h-[580px]"
          }`}
        >
          {activeEdgeObj ? (
            <div className="space-y-4 overflow-y-auto hide-scrollbar">
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    RELATION_TYPE_META[activeEdgeObj.rel.type].pillClass
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: RELATION_TYPE_META[activeEdgeObj.rel.type].color }}
                  />
                  {isAr
                    ? RELATION_TYPE_META[activeEdgeObj.rel.type].labelAr
                    : RELATION_TYPE_META[activeEdgeObj.rel.type].labelEn}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedLinkId(null)}
                  aria-label={isAr ? "إغلاق" : "Close edge detail"}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-sm font-bold text-white flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNodeId(activeEdgeObj.src.id);
                    setSelectedLinkId(null);
                  }}
                  className="hover:text-red-300 transition-colors cursor-pointer"
                >
                  {isAr ? activeEdgeObj.src.nameAr : activeEdgeObj.src.nameEn}
                </button>
                <span
                  className="font-mono text-xs"
                  style={{ color: RELATION_TYPE_META[activeEdgeObj.rel.type].color }}
                >
                  ↔
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNodeId(activeEdgeObj.tgt.id);
                    setSelectedLinkId(null);
                  }}
                  className="hover:text-red-300 transition-colors cursor-pointer"
                >
                  {isAr ? activeEdgeObj.tgt.nameAr : activeEdgeObj.tgt.nameEn}
                </button>
              </div>

              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-200">
                  {isAr ? activeEdgeObj.rel.labelAr : activeEdgeObj.rel.labelEn}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {isAr ? activeEdgeObj.rel.detailAr : activeEdgeObj.rel.detailEn}
                </p>
              </div>
            </div>
          ) : selectedNode ? (
            <div className="flex flex-col h-full min-h-0 gap-4">
              {/* Selected Character Header */}
              <div className="flex items-center gap-3.5 pb-3 border-b border-white/10">
                <div
                  className="w-14 h-14 rounded-2xl overflow-hidden border-2 shrink-0 flex items-center justify-center bg-slate-900 font-bold text-white"
                  style={{ borderColor: selectedNode.character.accentColor }}
                >
                  {selectedNode.portraitUrl ? (
                    <img
                      src={selectedNode.portraitUrl}
                      alt={isAr ? selectedNode.character.nameAr : selectedNode.character.nameEn}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span>{selectedNode.initials}</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {isAr
                      ? selectedNode.character.affiliationLabelAr
                      : selectedNode.character.affiliationLabelEn}
                  </div>
                  <h3 className="text-base font-bold text-white truncate">
                    {isAr ? selectedNode.character.nameAr : selectedNode.character.nameEn}
                  </h3>
                  <div className="text-xs text-slate-300 truncate">
                    {isAr ? selectedNode.character.aliasAr : selectedNode.character.aliasEn}
                  </div>
                </div>
              </div>

              {/* Connections List */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pe-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
                  <span>
                    {isAr ? "الشبكة المرتبطة" : "Direct Connections"}
                  </span>
                  <span className="text-white">{selectedConnections.length}</span>
                </div>

                {selectedConnections.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    {isAr
                      ? "لا توجد روابط ضمن هذا التصنيف."
                      : "No relationships match the current filter."}
                  </p>
                ) : (
                  selectedConnections.map(({ rel, other }) => {
                    const meta = RELATION_TYPE_META[rel.type];
                    return (
                      <div
                        key={rel.id}
                        className="rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 p-3 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedNodeId(other.id);
                              setSelectedLinkId(null);
                            }}
                            className="text-xs font-bold text-white hover:text-red-300 transition-colors text-start truncate cursor-pointer"
                          >
                            {isAr ? other.nameAr : other.nameEn}
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${meta.pillClass}`}
                          >
                            {isAr ? rel.labelAr : rel.labelEn}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-2">
                          {isAr ? rel.detailAr : rel.detailEn}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenCharacterProfile(selectedNode.character)}
                className="glass-btn-active min-h-[42px] w-full rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>{isAr ? "فتح ملف الشخصية الكامل" : "Open Full Character Profile"}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-2 text-slate-400">
              <Network className="w-8 h-8 text-red-400/70" />
              <p className="text-xs">
                {isAr
                  ? "اضغط على أي شخصية داخل المخطط لاستعراض تحالفاتها وعداواتها."
                  : "Select any character node to explore their alliances and rivalries."}
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
