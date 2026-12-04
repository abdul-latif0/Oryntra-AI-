import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  type Edge,
  type Node,
  type NodeTypes,
} from '@xyflow/react';
import {
  Copy,
  Check,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Route,
  Cpu,
  Info,
  Sparkles,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import StateGraphNode, { type NodeVisualStatus, type StateNodeData } from '../components/StateGraphNode';
import type { StateCode } from '../lib/states';
import type {
  GraphEdgeData,
  GraphNodeData,
  GraphResponse,
  SearchAlgorithm,
  SearchResult,
} from '../types';

const nodeTypes: NodeTypes = {
  stateNode: StateGraphNode,
};

// Planar layered coordinates so D -> G -> C forms a clean upper loop with zero edge crossings
const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  A: { x: 20, y: 230 },
  B: { x: 220, y: 230 },
  C: { x: 430, y: 230 },
  G: { x: 540, y: 20 },
  D: { x: 670, y: 130 },
  E: { x: 900, y: 130 },
  F: { x: 670, y: 330 },
  H: { x: 900, y: 330 },
};

interface RoutePreset {
  id: 'P1' | 'P2' | 'P3' | 'P4';
  title: string;
  description: string;
  path: StateCode[];
  cost: number;
  tag?: string;
}

const ROUTES: RoutePreset[] = [
  {
    id: 'P1',
    title: 'P1: Normal Task',
    description: 'Normal task — no approval needed',
    path: ['A', 'B', 'C', 'F', 'H'],
    cost: 9,
    tag: 'SHORTEST',
  },
  {
    id: 'P2',
    title: 'P2: Sensitive (1st Approval)',
    description: 'Sensitive task — approved first time',
    path: ['A', 'B', 'C', 'D', 'E', 'F', 'H'],
    cost: 20,
  },
  {
    id: 'P3',
    title: 'P3: Rejected Once → Normal Exec',
    description: 'Rejected once, revised, then executed',
    path: ['A', 'B', 'C', 'D', 'G', 'C', 'F', 'H'],
    cost: 23,
  },
  {
    id: 'P4',
    title: 'P4: Rejected Once → Approved',
    description: 'Rejected once, revised, approved on second request',
    path: ['A', 'B', 'C', 'D', 'G', 'C', 'D', 'E', 'F', 'H'],
    cost: 34,
  },
];

const ALGORITHM_LABELS: Record<SearchAlgorithm, string> = {
  BFS: 'BFS',
  DFS: 'DFS',
  UCS: 'Uniform Cost',
  ASTAR: 'A*',
  HEURISTIC: 'Heuristic Search',
};

const WORKING_PRINCIPLES: Record<SearchAlgorithm, string> = {
  BFS: 'Explores level by level using a FIFO queue',
  DFS: 'Explores as deep as possible first using a LIFO stack',
  UCS: 'Expands lowest cumulative path cost g(n) first using a priority queue',
  ASTAR: 'Expands lowest f(n) = g(n) + h(n) first using a priority queue',
  HEURISTIC: 'Expands lowest heuristic h(n) first using a priority queue (Greedy Best-First)',
};

const PYTHON_GRAPH_SNIPPET = `graph = {
    'A': {'B': 1},
    'B': {'C': 5},
    'C': {'D': 1, 'F': 2},
    'D': {'E': 10, 'G': 10},
    'E': {'F': 2},
    'F': {'H': 1},
    'G': {'C': 3},
    'H': {}
}
start = 'A'   # Task Received (initial state)
goal  = 'H'   # Audit Logged (goal state)
h = {'A': 9, 'B': 8, 'C': 3, 'D': 13,
     'E': 3, 'F': 1, 'G': 6, 'H': 0}`;

function getEdgeHandleIds(fromCode: string, toCode: string): {
  sourceHandle?: string;
  targetHandle?: string;
} {
  if (fromCode === 'D' && toCode === 'G') {
    return { sourceHandle: 'top-source', targetHandle: 'bottom-target' };
  }
  if (fromCode === 'G' && toCode === 'C') {
    return { sourceHandle: 'bottom-source', targetHandle: 'top-target' };
  }
  if (fromCode === 'E' && toCode === 'F') {
    return { sourceHandle: 'bottom-source', targetHandle: 'top-target' };
  }
  return {};
}

function pathContainsEdge(path: string[], from: string, to: string): boolean {
  for (let i = 0; i < path.length - 1; i++) {
    if (path[i] === from && path[i + 1] === to) return true;
  }
  return false;
}

export default function GraphPage() {
  const { showToast } = useToast();

  const [graphData, setGraphData] = useState<GraphResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedNodeCode, setSelectedNodeCode] = useState<StateCode>('A');
  const [activeRouteId, setActiveRouteId] = useState<RoutePreset['id'] | null>(null);
  const [copied, setCopied] = useState(false);

  // Search algorithm animation state
  const [algorithm, setAlgorithm] = useState<SearchAlgorithm>('BFS');
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(750);
  const [runningSearch, setRunningSearch] = useState(false);

  // Live comparison table state
  const [comparisonResults, setComparisonResults] = useState<SearchResult[]>([]);
  const [comparisonLoading, setComparisonLoading] = useState(true);

  const loadGraphAndComparisons = useCallback(async () => {
    setLoading(true);
    setComparisonLoading(true);
    setError('');
    try {
      const [graphRes, bfsRes, dfsRes, ucsRes, astarRes, heuristicRes] = await Promise.all([
        api.get<GraphResponse>('/graph'),
        api.post<SearchResult>('/search', { algorithm: 'BFS', start: 'A', goal: 'H' }),
        api.post<SearchResult>('/search', { algorithm: 'DFS', start: 'A', goal: 'H' }),
        api.post<SearchResult>('/search', { algorithm: 'UCS', start: 'A', goal: 'H' }),
        api.post<SearchResult>('/search', { algorithm: 'ASTAR', start: 'A', goal: 'H' }),
        api.post<SearchResult>('/search', { algorithm: 'HEURISTIC', start: 'A', goal: 'H' }),
      ]);
      setGraphData(graphRes.data);
      setComparisonResults([
        bfsRes.data,
        dfsRes.data,
        ucsRes.data,
        astarRes.data,
        heuristicRes.data,
      ]);
      setSearchResult(bfsRes.data);
      setStepIndex(0);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load graph and search results.'));
    } finally {
      setLoading(false);
      setComparisonLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGraphAndComparisons();
  }, [loadGraphAndComparisons]);

  // Run selected search algorithm on backend when algorithm changes
  async function handleSelectAlgorithm(algo: SearchAlgorithm) {
    setIsPlaying(false);
    setActiveRouteId(null);
    setAlgorithm(algo);
    setRunningSearch(true);
    try {
      const res = await api.post<SearchResult>('/search', {
        algorithm: algo,
        start: 'A',
        goal: 'H',
      });
      setSearchResult(res.data);
      setStepIndex(0);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to execute search algorithm.'), 'error');
    } finally {
      setRunningSearch(false);
    }
  }

  // Playback interval
  useEffect(() => {
    if (!isPlaying || !searchResult) return;
    if (stepIndex >= searchResult.steps.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setStepIndex((prev) => Math.min(prev + 1, searchResult.steps.length - 1));
    }, speedMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, searchResult, speedMs]);

  function handlePlay() {
    if (!searchResult) return;
    setActiveRouteId(null);
    if (stepIndex >= searchResult.steps.length - 1) {
      setStepIndex(0);
    }
    setIsPlaying(true);
  }

  function handleStepForward() {
    if (!searchResult) return;
    setActiveRouteId(null);
    setIsPlaying(false);
    setStepIndex((prev) => Math.min(prev + 1, searchResult.steps.length - 1));
  }

  function handleResetAnimation() {
    setIsPlaying(false);
    setStepIndex(0);
  }

  function handleSelectRoute(route: RoutePreset) {
    setIsPlaying(false);
    setActiveRouteId((prev) => (prev === route.id ? null : route.id));
  }

  async function handleCopyPython() {
    try {
      await navigator.clipboard.writeText(PYTHON_GRAPH_SNIPPET);
      setCopied(true);
      showToast('Python graph dictionary copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Unable to copy automatically — please copy manually.', 'error');
    }
  }

  const activeRoute = ROUTES.find((r) => r.id === activeRouteId) || null;
  const currentStep = searchResult?.steps[stepIndex] || null;
  const isFinalSearchStep =
    Boolean(searchResult) && stepIndex === (searchResult?.steps.length ?? 1) - 1;

  // Compute React Flow nodes & edges dynamically from DB data + highlight state
  const flowNodes: Node<StateNodeData>[] = useMemo(() => {
    if (!graphData) return [];

    const frontierSet = new Set((currentStep?.frontier || []).map((f) => f.node));
    const visitedSet = new Set(currentStep?.visited || []);
    const finalPathSet = new Set(isFinalSearchStep ? searchResult?.path || [] : []);
    const routeSet = new Set(activeRoute ? activeRoute.path : []);

    return graphData.nodes.map((n: GraphNodeData) => {
      let visualStatus: NodeVisualStatus = 'default';

      if (activeRoute) {
        if (routeSet.has(n.code)) visualStatus = 'path';
      } else if (currentStep && (stepIndex > 0 || isPlaying)) {
        if (isFinalSearchStep && finalPathSet.has(n.code)) {
          visualStatus = 'path';
        } else if (currentStep.currentNode === n.code) {
          visualStatus = 'current';
        } else if (frontierSet.has(n.code)) {
          visualStatus = 'frontier';
        } else if (visitedSet.has(n.code)) {
          visualStatus = 'visited';
        }
      } else if (selectedNodeCode === n.code) {
        visualStatus = 'selected';
      }

      return {
        id: n.code,
        type: 'stateNode',
        position: NODE_POSITIONS[n.code] || { x: 100, y: 100 },
        data: {
          code: n.code,
          label: n.label,
          heuristic: n.heuristic,
          isInitial: n.isInitial,
          isGoal: n.isGoal,
          visualStatus,
          isRejectionNode: n.code === 'G',
        },
      };
    });
  }, [
    graphData,
    activeRoute,
    currentStep,
    stepIndex,
    isPlaying,
    isFinalSearchStep,
    searchResult,
    selectedNodeCode,
  ]);

  const flowEdges: Edge[] = useMemo(() => {
    if (!graphData) return [];

    const activePath: string[] = activeRoute
      ? activeRoute.path
      : isFinalSearchStep && searchResult
        ? searchResult.path
        : [];

    return graphData.edges.map((e: GraphEdgeData) => {
      const isRejectionEdge =
        (e.fromCode === 'D' && e.toCode === 'G') || (e.fromCode === 'G' && e.toCode === 'C');
      const isHighlighted = activePath.length > 0 && pathContainsEdge(activePath, e.fromCode, e.toCode);
      const handles = getEdgeHandleIds(e.fromCode, e.toCode);

      let strokeColor = isRejectionEdge ? '#e11d48' : '#64748b';
      let strokeWidth = isRejectionEdge ? 2.5 : 2;

      if (isHighlighted) {
        strokeColor = activeRoute ? '#4f46e5' : '#059669';
        strokeWidth = 3.5;
      }

      return {
        id: e.id,
        source: e.fromCode,
        target: e.toCode,
        ...handles,
        type: 'smoothstep',
        animated: isHighlighted || isRejectionEdge,
        label: `${e.cost} min`,
        labelStyle: {
          fill: isHighlighted ? '#0f172a' : isRejectionEdge ? '#9f1239' : '#334155',
          fontWeight: 700,
          fontSize: 11,
        },
        labelBgStyle: {
          fill: isHighlighted ? '#ecfdf5' : isRejectionEdge ? '#fff1f2' : '#ffffff',
          fillOpacity: 0.95,
        },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        style: {
          stroke: strokeColor,
          strokeWidth,
          strokeDasharray: isRejectionEdge && !isHighlighted ? '6 4' : undefined,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 18,
          height: 18,
        },
      };
    });
  }, [graphData, activeRoute, isFinalSearchStep, searchResult]);

  const selectedNode = graphData?.nodes.find((n) => n.code === selectedNodeCode) || null;
  const incomingEdges = (graphData?.edges || []).filter((e) => e.toCode === selectedNodeCode);
  const outgoingEdges = (graphData?.edges || []).filter((e) => e.fromCode === selectedNodeCode);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-[460px] animate-pulse rounded-xl bg-slate-200" />
      </div>
    );
  }

  if (error || !graphData) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-semibold">{error || 'Unable to load state-space graph.'}</p>
        <button
          type="button"
          onClick={loadGraphAndComparisons}
          className="mt-3 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Graph Representation &amp; Search Algorithms
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          AI Lab state-space search formulation (A–H), weighted transitions, P1–P4 workflow routes, and live BFS / DFS / UCS / A* / Heuristic Search animations.
        </p>
      </div>

      {/* a) Problem Formulation */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Info className="h-4 w-4 text-indigo-600" />
          <span>a) AI State-Space Problem Formulation</span>
        </div>
        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">INITIAL &amp; GOAL STATES</div>
            <div className="mt-1 text-slate-800">
              <strong>Initial:</strong> A — Task Received
              <br />
              <strong>Goal:</strong> H — Audit Logged
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">STATE SPACE (8 STATES)</div>
            <div className="mt-1 text-slate-800">
              A, B, C, D, E, F, G, H representing every lifecycle stage of an Oryntra task.
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">ACTIONS (8 OPERATORS)</div>
            <div className="mt-1 text-slate-800">
              Assign Agent, Prepare Draft, Request Approval, Approve, Reject, Revise Draft, Execute Action, Log Audit
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">TRANSITION, COST &amp; GOAL TEST</div>
            <div className="mt-1 text-slate-800">
              <strong>Transition:</strong> 9 weighted directed edges (e.g. Reject: D → G)
              <br />
              <strong>Path Cost:</strong> Sum of minutes • <strong>Goal Test:</strong> state == H
            </div>
          </div>
        </div>
      </section>

      {/* b) Interactive Graph + Node Detail Panel */}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div className="text-sm font-semibold text-slate-900">
              b) Interactive State-Space Graph ({graphData.nodes.length} Nodes, {graphData.edges.length} Edges)
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Current
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Frontier
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-500" /> Visited
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Path
              </span>
              <span className="inline-flex items-center gap-1 text-rose-700">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-600" /> D → G → C Loop
              </span>
            </div>
          </div>

          <div className="h-[460px] w-full bg-slate-50">
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.16 }}
              nodesDraggable={false}
              nodesConnectable={false}
              onNodeClick={(_event, node) => setSelectedNodeCode(node.id as StateCode)}
            >
              <Background gap={20} color="#cbd5e1" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        </div>

        {/* Node Detail Side Panel + Python Dict */}
        <div className="space-y-4 xl:col-span-4">
          {/* Selected Node Details */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Selected State Node
              </span>
              {selectedNode && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-bold text-indigo-700">
                  h({selectedNode.code}) = {selectedNode.heuristic}
                </span>
              )}
            </div>

            {selectedNode && (
              <div className="mt-3 space-y-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                      {selectedNode.code}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">{selectedNode.label}</h3>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {selectedNode.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-500">Incoming Edges</div>
                    {incomingEdges.length === 0 ? (
                      <div className="mt-1 text-slate-400">None (Initial State)</div>
                    ) : (
                      <ul className="mt-1 space-y-1">
                        {incomingEdges.map((e) => (
                          <li key={e.id} className="font-mono text-slate-700">
                            {e.fromCode} → {e.toCode} ({e.cost} min)
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <div className="font-semibold text-slate-500">Outgoing Edges</div>
                    {outgoingEdges.length === 0 ? (
                      <div className="mt-1 text-slate-400">None (Goal State)</div>
                    ) : (
                      <ul className="mt-1 space-y-1">
                        {outgoingEdges.map((e) => (
                          <li key={e.id} className="font-mono text-slate-700">
                            {e.fromCode} → {e.toCode} ({e.cost} min)
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Copyable Python Dictionary */}
          <div className="rounded-xl border border-slate-200 bg-slate-950 p-4 text-slate-100 shadow-2xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Python Graph Dictionary (1-to-1 with DB)
              </span>
              <button
                type="button"
                onClick={handleCopyPython}
                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-indigo-200">
              {PYTHON_GRAPH_SNIPPET}
            </pre>
          </div>
        </div>
      </div>

      {/* c) Four Routes P1-P4 */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Route className="h-4 w-4 text-indigo-600" />
            <span>c) Four Workflow Routes (P1–P4) — Click to Highlight on Graph</span>
          </div>
          {activeRoute && (
            <button
              type="button"
              onClick={() => setActiveRouteId(null)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Clear Route Highlight
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ROUTES.map((route) => {
            const isSelected = activeRouteId === route.id;
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => handleSelectRoute(route)}
                className={`rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
                    : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{route.title}</span>
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-700">
                    {route.cost} min
                  </span>
                </div>
                <div className="mt-1.5 font-mono text-[11px] font-semibold text-slate-700">
                  {route.path.join(' → ')}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>{route.description}</span>
                  {route.tag && (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      {route.tag}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 7: Search Algorithms — BFS, DFS, A* */}
      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Cpu className="h-4 w-4 text-indigo-600" />
              <span>Search Algorithms (BFS, DFS, UCS, A*, Heuristic) — Backend Execution &amp; Step Animation</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Start = <strong>A</strong> • Goal = <strong>H</strong> (computed via <code>POST /api/search</code>)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['BFS', 'DFS', 'UCS', 'ASTAR', 'HEURISTIC'] as SearchAlgorithm[]).map((algo) => (
              <button
                key={algo}
                type="button"
                disabled={runningSearch}
                onClick={() => handleSelectAlgorithm(algo)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  algorithm === algo
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {ALGORITHM_LABELS[algo]}
              </button>
            ))}
          </div>
        </div>

        {/* Animation Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {!isPlaying ? (
              <button
                type="button"
                onClick={handlePlay}
                disabled={!searchResult}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Play</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsPlaying(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleStepForward}
              disabled={!searchResult || stepIndex >= (searchResult?.steps.length ?? 1) - 1}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>Step Forward</span>
            </button>

            <button
              type="button"
              onClick={handleResetAnimation}
              disabled={!searchResult}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <label htmlFor="speed-select" className="font-semibold text-slate-600">
              Speed:
            </label>
            <select
              id="speed-select"
              value={speedMs}
              onChange={(e) => setSpeedMs(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              <option value={1200}>Slow (1.2s)</option>
              <option value={750}>Normal (0.75s)</option>
              <option value={300}>Fast (0.3s)</option>
            </select>
            {searchResult && (
              <span className="rounded bg-white px-2.5 py-1 font-mono font-semibold text-slate-700">
                Step {stepIndex + 1} / {searchResult.steps.length}
              </span>
            )}
          </div>
        </div>

        {/* Step Side Panel + Final Result Panel */}
        {searchResult && currentStep && (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Step Inspector */}
            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-7">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Step {currentStep.stepNumber}: {currentStep.action}
                </span>
                {currentStep.currentNode && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    Current: {currentStep.currentNode}
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-800">{currentStep.note}</p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {algorithm === 'BFS'
                      ? 'Frontier (Queue)'
                      : algorithm === 'DFS'
                        ? 'Frontier (Stack — Top First)'
                        : algorithm === 'UCS'
                          ? 'Priority Queue (Ordered by g(n))'
                          : algorithm === 'HEURISTIC'
                            ? 'Open List (Priority Queue by h(n))'
                            : 'Open List (Priority Queue)'}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {currentStep.frontier.length === 0 ? (
                      <span className="text-xs text-slate-400">Empty</span>
                    ) : (
                      currentStep.frontier.map((item, idx) => (
                        <span
                          key={`${item.node}-${idx}`}
                          className="rounded-md bg-sky-50 px-2 py-1 font-mono text-xs font-semibold text-sky-800 ring-1 ring-sky-200"
                        >
                          {algorithm === 'ASTAR'
                            ? `${item.node}(g=${item.g},h=${item.h},f=${item.f})`
                            : algorithm === 'UCS'
                              ? `${item.node}(g=${item.g})`
                              : algorithm === 'HEURISTIC'
                                ? `${item.node}(h=${item.h})`
                                : item.node}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Visited / Expansion Order So Far
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {currentStep.visited.length === 0 ? (
                      <span className="text-xs text-slate-400">None yet</span>
                    ) : (
                      currentStep.visited.map((node, idx) => (
                        <span
                          key={`${node}-${idx}`}
                          className="rounded-md bg-teal-50 px-2 py-1 font-mono text-xs font-semibold text-teal-800 ring-1 ring-teal-200"
                        >
                          {node}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Priority Queue Evaluation Table (UCS / A* / Heuristic) */}
              {(algorithm === 'UCS' || algorithm === 'ASTAR' || algorithm === 'HEURISTIC') &&
                currentStep.consideredNodes && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {algorithm === 'ASTAR'
                        ? 'A* Evaluation Table (f = g + h)'
                        : algorithm === 'UCS'
                          ? 'Uniform Cost Evaluation Table (Priority = g(n))'
                          : 'Heuristic Search Evaluation Table (Priority = h(n))'}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="pb-1.5 pr-3">Node</th>
                            <th className="pb-1.5 pr-3">g(n)</th>
                            {algorithm !== 'UCS' && <th className="pb-1.5 pr-3">h(n)</th>}
                            <th className="pb-1.5 pr-3">
                              {algorithm === 'ASTAR' ? 'f(n)' : 'Priority'}
                            </th>
                            <th className="pb-1.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {currentStep.consideredNodes.map((row) => (
                            <tr key={row.node}>
                              <td className="py-1.5 pr-3 font-bold text-slate-900">{row.node}</td>
                              <td className="py-1.5 pr-3">{row.g}</td>
                              {algorithm !== 'UCS' && <td className="py-1.5 pr-3">{row.h}</td>}
                              <td className="py-1.5 pr-3 font-bold text-indigo-700">{row.f}</td>
                              <td className="py-1.5">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    row.status === 'GOAL'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : row.status === 'OPEN'
                                        ? 'bg-sky-100 text-sky-800'
                                        : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {row.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </div>

            {/* Final Result Panel */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                <span>Final Search Result ({ALGORITHM_LABELS[algorithm]})</span>
              </div>

              <div className="mt-3 space-y-3 text-sm">
                <div className="rounded-lg bg-emerald-50/70 p-3">
                  <div className="text-xs font-semibold text-emerald-800">Path Found</div>
                  <div className="mt-1 font-mono text-sm font-bold text-emerald-950">
                    {searchResult.path.join(' → ')}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <div className="text-lg font-bold text-slate-900">
                      {searchResult.totalCost} min
                    </div>
                    <div className="text-[11px] text-slate-500">Total Cost</div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <div className="text-lg font-bold text-slate-900">
                      {searchResult.nodesExpanded}
                    </div>
                    <div className="text-[11px] text-slate-500">Expanded</div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <div
                      className={`text-lg font-bold ${
                        searchResult.isOptimal ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {searchResult.isOptimal ? 'Yes' : 'No'}
                    </div>
                    <div className="text-[11px] text-slate-500">Optimal?</div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <span className="font-semibold text-slate-600">Full Expansion Order: </span>
                  <span className="font-mono font-bold text-slate-900">
                    {searchResult.expansionOrder.join(' ')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Live Comparison Table */}
        <div className="pt-2">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            Live Algorithm Comparison Table (Computed by Backend API)
          </h3>
          {comparisonLoading ? (
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 font-semibold">Algorithm</th>
                    <th className="px-4 py-3 font-semibold">Path Found</th>
                    <th className="px-4 py-3 font-semibold">Expansion Order</th>
                    <th className="px-4 py-3 font-semibold">Path Cost</th>
                    <th className="px-4 py-3 font-semibold">Nodes Expanded</th>
                    <th className="px-4 py-3 font-semibold">Optimal?</th>
                    <th className="px-4 py-3 font-semibold">Working Principle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {comparisonResults.map((row) => (
                    <tr key={row.algorithm} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {ALGORITHM_LABELS[row.algorithm]}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-800">
                        {row.path.join(' → ')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                        {row.expansionOrder.join(' ')}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {row.totalCost} min
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {row.nodesExpanded}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            row.isOptimal
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {row.isOptimal ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {WORKING_PRINCIPLES[row.algorithm]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
