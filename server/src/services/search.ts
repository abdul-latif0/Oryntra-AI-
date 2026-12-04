export type SearchAlgorithm = 'BFS' | 'DFS' | 'UCS' | 'ASTAR' | 'HEURISTIC';

export interface GraphEdgeRecord {
  fromCode: string;
  toCode: string;
  cost: number;
  order: number;
}

export interface GraphNodeRecord {
  code: string;
  label: string;
  heuristic: number;
}

export interface FrontierEntry {
  node: string;
  g?: number;
  h?: number;
  f?: number;
  path?: string[];
}

export interface ConsideredNodeRow {
  node: string;
  g: number;
  h: number;
  f: number;
  status: 'OPEN' | 'CLOSED' | 'GOAL';
}

export interface SearchStep {
  stepNumber: number;
  currentNode: string | null;
  action: string;
  note: string;
  frontier: FrontierEntry[];
  visited: string[];
  currentPath: string[];
  consideredNodes?: ConsideredNodeRow[];
}

export interface SearchResult {
  algorithm: SearchAlgorithm;
  start: string;
  goal: string;
  path: string[];
  totalCost: number;
  nodesExpanded: number;
  expansionOrder: string[];
  isOptimal: boolean;
  steps: SearchStep[];
}

type AdjacencyList = Record<string, Array<{ to: string; cost: number }>>;

function buildAdjacency(
  nodes: GraphNodeRecord[],
  edges: GraphEdgeRecord[]
): { adj: AdjacencyList; heuristics: Record<string, number> } {
  const adj: AdjacencyList = {};
  const heuristics: Record<string, number> = {};

  for (const n of nodes) {
    adj[n.code] = [];
    heuristics[n.code] = n.heuristic;
  }

  const sortedEdges = [...edges].sort((a, b) => a.order - b.order);
  for (const e of sortedEdges) {
    if (!adj[e.fromCode]) adj[e.fromCode] = [];
    adj[e.fromCode].push({ to: e.toCode, cost: e.cost });
  }

  return { adj, heuristics };
}

function computePathCost(adj: AdjacencyList, path: string[]): number {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i];
    const to = path[i + 1];
    const edge = (adj[from] || []).find((e) => e.to === to);
    if (edge) total += edge.cost;
  }
  return total;
}

/**
 * Computes true optimal cost from start to goal via Dijkstra so optimality
 * is evaluated dynamically from the database graph rather than hardcoded.
 */
function findOptimalCost(adj: AdjacencyList, start: string, goal: string): number {
  const dist: Record<string, number> = { [start]: 0 };
  const pq: Array<{ node: string; cost: number }> = [{ node: start, cost: 0 }];
  const settled = new Set<string>();

  while (pq.length > 0) {
    pq.sort((a, b) => a.cost - b.cost);
    const current = pq.shift()!;
    if (settled.has(current.node)) continue;
    settled.add(current.node);
    if (current.node === goal) return current.cost;

    for (const edge of adj[current.node] || []) {
      const nextCost = current.cost + edge.cost;
      if (dist[edge.to] === undefined || nextCost < dist[edge.to]) {
        dist[edge.to] = nextCost;
        pq.push({ node: edge.to, cost: nextCost });
      }
    }
  }
  return Infinity;
}

function runBFS(adj: AdjacencyList, start: string, goal: string): SearchResult {
  const queue: Array<{ node: string; path: string[] }> = [{ node: start, path: [start] }];
  const discovered = new Set<string>([start]);
  const visitedOrder: string[] = [];
  const steps: SearchStep[] = [];
  let foundPath: string[] = [];

  steps.push({
    stepNumber: 1,
    currentNode: null,
    action: 'Initialize Queue',
    note: `Initialize BFS queue with start state ${start}.`,
    frontier: queue.map((q) => ({ node: q.node, path: q.path })),
    visited: [],
    currentPath: [],
  });

  while (queue.length > 0) {
    const current = queue.shift()!;
    visitedOrder.push(current.node);

    if (current.node === goal) {
      foundPath = current.path;
      steps.push({
        stepNumber: steps.length + 1,
        currentNode: current.node,
        action: `Goal Reached (${goal})`,
        note: `Popped ${current.node} from queue. Goal state ${goal} reached! Path: ${foundPath.join(' -> ')}.`,
        frontier: queue.map((q) => ({ node: q.node, path: q.path })),
        visited: [...visitedOrder],
        currentPath: foundPath,
      });
      break;
    }

    const added: string[] = [];
    for (const edge of adj[current.node] || []) {
      if (!discovered.has(edge.to)) {
        discovered.add(edge.to);
        queue.push({ node: edge.to, path: [...current.path, edge.to] });
        added.push(edge.to);
      }
    }

    steps.push({
      stepNumber: steps.length + 1,
      currentNode: current.node,
      action: `Expand ${current.node}`,
      note:
        added.length > 0
          ? `Popped ${current.node} from queue. Enqueued undiscovered neighbor(s): ${added.join(', ')}.`
          : `Popped ${current.node} from queue. All neighbors already discovered.`,
      frontier: queue.map((q) => ({ node: q.node, path: q.path })),
      visited: [...visitedOrder],
      currentPath: current.path,
    });
  }

  const totalCost = computePathCost(adj, foundPath);
  const optimalCost = findOptimalCost(adj, start, goal);

  return {
    algorithm: 'BFS',
    start,
    goal,
    path: foundPath,
    totalCost,
    nodesExpanded: visitedOrder.length,
    expansionOrder: visitedOrder,
    isOptimal: totalCost === optimalCost,
    steps,
  };
}

function runDFS(adj: AdjacencyList, start: string, goal: string): SearchResult {
  const stack: Array<{ node: string; path: string[] }> = [{ node: start, path: [start] }];
  const visitedSet = new Set<string>();
  const visitedOrder: string[] = [];
  const steps: SearchStep[] = [];
  let foundPath: string[] = [];

  steps.push({
    stepNumber: 1,
    currentNode: null,
    action: 'Initialize Stack',
    note: `Initialize DFS stack with start state ${start}.`,
    frontier: [...stack].reverse().map((s) => ({ node: s.node, path: s.path })),
    visited: [],
    currentPath: [],
  });

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (visitedSet.has(current.node)) continue;

    visitedSet.add(current.node);
    visitedOrder.push(current.node);

    if (current.node === goal) {
      foundPath = current.path;
      steps.push({
        stepNumber: steps.length + 1,
        currentNode: current.node,
        action: `Goal Reached (${goal})`,
        note: `Popped ${current.node} from stack. Goal state ${goal} reached! Path: ${foundPath.join(' -> ')}.`,
        frontier: [...stack].reverse().map((s) => ({ node: s.node, path: s.path })),
        visited: [...visitedOrder],
        currentPath: foundPath,
      });
      break;
    }

    // Push neighbors in reverse edge order so the first dictionary neighbor sits on top of the stack
    const neighbors = adj[current.node] || [];
    const pushed: string[] = [];
    for (let i = neighbors.length - 1; i >= 0; i--) {
      const next = neighbors[i].to;
      if (!visitedSet.has(next)) {
        stack.push({ node: next, path: [...current.path, next] });
        pushed.unshift(next);
      }
    }

    steps.push({
      stepNumber: steps.length + 1,
      currentNode: current.node,
      action: `Expand ${current.node}`,
      note:
        pushed.length > 0
          ? `Popped ${current.node} from stack. Pushed neighbor(s) (preserving dict order on top): ${pushed.join(', ')}.`
          : `Popped ${current.node} from stack. No unvisited neighbors to push.`,
      frontier: [...stack].reverse().map((s) => ({ node: s.node, path: s.path })),
      visited: [...visitedOrder],
      currentPath: current.path,
    });
  }

  const totalCost = computePathCost(adj, foundPath);
  const optimalCost = findOptimalCost(adj, start, goal);

  return {
    algorithm: 'DFS',
    start,
    goal,
    path: foundPath,
    totalCost,
    nodesExpanded: visitedOrder.length,
    expansionOrder: visitedOrder,
    isOptimal: totalCost === optimalCost,
    steps,
  };
}

function runAStar(
  adj: AdjacencyList,
  heuristics: Record<string, number>,
  start: string,
  goal: string
): SearchResult {
  interface OpenItem {
    node: string;
    g: number;
    h: number;
    f: number;
    path: string[];
  }

  const startH = heuristics[start] ?? 0;
  let openList: OpenItem[] = [{ node: start, g: 0, h: startH, f: startH, path: [start] }];
  const bestG: Record<string, number> = { [start]: 0 };
  const closedSet = new Set<string>();
  const visitedOrder: string[] = [];
  const consideredMap = new Map<string, ConsideredNodeRow>();
  consideredMap.set(start, { node: start, g: 0, h: startH, f: startH, status: 'OPEN' });

  const steps: SearchStep[] = [];
  let foundPath: string[] = [];

  steps.push({
    stepNumber: 1,
    currentNode: null,
    action: 'Initialize Open List',
    note: `Initialize A* open list with ${start} (g=0, h=${startH}, f=${startH}).`,
    frontier: openList.map((o) => ({ node: o.node, g: o.g, h: o.h, f: o.f, path: o.path })),
    visited: [],
    currentPath: [],
    consideredNodes: Array.from(consideredMap.values()),
  });

  while (openList.length > 0) {
    openList.sort((a, b) => (a.f !== b.f ? a.f - b.f : a.h - b.h));
    const current = openList.shift()!;
    if (closedSet.has(current.node)) continue;

    closedSet.add(current.node);
    visitedOrder.push(current.node);

    if (current.node === goal) {
      foundPath = current.path;
      consideredMap.set(current.node, {
        node: current.node,
        g: current.g,
        h: current.h,
        f: current.f,
        status: 'GOAL',
      });
      steps.push({
        stepNumber: steps.length + 1,
        currentNode: current.node,
        action: `Goal Reached (${goal})`,
        note: `Selected ${current.node} with lowest f=${current.f} (g=${current.g}, h=${current.h}). Goal reached!`,
        frontier: openList.map((o) => ({ node: o.node, g: o.g, h: o.h, f: o.f, path: o.path })),
        visited: [...visitedOrder],
        currentPath: foundPath,
        consideredNodes: Array.from(consideredMap.values()),
      });
      break;
    }

    consideredMap.set(current.node, {
      node: current.node,
      g: current.g,
      h: current.h,
      f: current.f,
      status: 'CLOSED',
    });

    const updates: string[] = [];
    for (const edge of adj[current.node] || []) {
      if (closedSet.has(edge.to)) continue;
      const g = current.g + edge.cost;
      const h = heuristics[edge.to] ?? 0;
      const f = g + h;

      if (bestG[edge.to] === undefined || g < bestG[edge.to]) {
        bestG[edge.to] = g;
        openList = openList.filter((o) => o.node !== edge.to);
        openList.push({
          node: edge.to,
          g,
          h,
          f,
          path: [...current.path, edge.to],
        });
        consideredMap.set(edge.to, { node: edge.to, g, h, f, status: 'OPEN' });
        updates.push(`${edge.to}(g=${g},h=${h},f=${f})`);
      }
    }

    openList.sort((a, b) => (a.f !== b.f ? a.f - b.f : a.h - b.h));

    steps.push({
      stepNumber: steps.length + 1,
      currentNode: current.node,
      action: `Expand ${current.node} (f=${current.f})`,
      note:
        updates.length > 0
          ? `Expanded ${current.node} (g=${current.g}, h=${current.h}, f=${current.f}). Updated open list: ${updates.join(', ')}.`
          : `Expanded ${current.node} (g=${current.g}, h=${current.h}, f=${current.f}). No new open nodes added.`,
      frontier: openList.map((o) => ({ node: o.node, g: o.g, h: o.h, f: o.f, path: o.path })),
      visited: [...visitedOrder],
      currentPath: current.path,
      consideredNodes: Array.from(consideredMap.values()),
    });
  }

  const totalCost = computePathCost(adj, foundPath);
  const optimalCost = findOptimalCost(adj, start, goal);

  return {
    algorithm: 'ASTAR',
    start,
    goal,
    path: foundPath,
    totalCost,
    nodesExpanded: visitedOrder.length,
    expansionOrder: visitedOrder,
    isOptimal: totalCost === optimalCost,
    steps,
  };
}

function runHeuristicSearch(
  adj: AdjacencyList,
  heuristics: Record<string, number>,
  start: string,
  goal: string
): SearchResult {
  interface OpenItem {
    node: string;
    g: number;
    h: number;
    f: number;
    path: string[];
  }

  const startH = heuristics[start] ?? 0;
  const openList: OpenItem[] = [{ node: start, g: 0, h: startH, f: startH, path: [start] }];
  const discovered = new Set<string>([start]);
  const visitedOrder: string[] = [];
  const consideredMap = new Map<string, ConsideredNodeRow>();
  consideredMap.set(start, { node: start, g: 0, h: startH, f: startH, status: 'OPEN' });

  const steps: SearchStep[] = [];
  let foundPath: string[] = [];

  steps.push({
    stepNumber: 1,
    currentNode: null,
    action: 'Initialize Open List',
    note: `Initialize Heuristic Search (Greedy Best-First) open list with ${start} (h=${startH}).`,
    frontier: openList.map((o) => ({ node: o.node, g: o.g, h: o.h, f: o.f, path: o.path })),
    visited: [],
    currentPath: [],
    consideredNodes: Array.from(consideredMap.values()),
  });

  while (openList.length > 0) {
    openList.sort((a, b) => (a.h !== b.h ? a.h - b.h : a.g - b.g));
    const current = openList.shift()!;
    visitedOrder.push(current.node);

    if (current.node === goal) {
      foundPath = current.path;
      consideredMap.set(current.node, {
        node: current.node,
        g: current.g,
        h: current.h,
        f: current.h,
        status: 'GOAL',
      });
      steps.push({
        stepNumber: steps.length + 1,
        currentNode: current.node,
        action: `Goal Reached (${goal})`,
        note: `Selected ${current.node} with lowest heuristic h=${current.h} (path cost g=${current.g}). Goal reached!`,
        frontier: openList.map((o) => ({ node: o.node, g: o.g, h: o.h, f: o.f, path: o.path })),
        visited: [...visitedOrder],
        currentPath: foundPath,
        consideredNodes: Array.from(consideredMap.values()),
      });
      break;
    }

    consideredMap.set(current.node, {
      node: current.node,
      g: current.g,
      h: current.h,
      f: current.h,
      status: 'CLOSED',
    });

    const added: string[] = [];
    for (const edge of adj[current.node] || []) {
      if (discovered.has(edge.to)) continue;
      discovered.add(edge.to);
      const g = current.g + edge.cost;
      const h = heuristics[edge.to] ?? 0;

      openList.push({
        node: edge.to,
        g,
        h,
        f: h,
        path: [...current.path, edge.to],
      });
      consideredMap.set(edge.to, { node: edge.to, g, h, f: h, status: 'OPEN' });
      added.push(`${edge.to}(h=${h})`);
    }

    openList.sort((a, b) => (a.h !== b.h ? a.h - b.h : a.g - b.g));

    steps.push({
      stepNumber: steps.length + 1,
      currentNode: current.node,
      action: `Expand ${current.node} (h=${current.h})`,
      note:
        added.length > 0
          ? `Expanded ${current.node} (h=${current.h}, g=${current.g}). Enqueued undiscovered neighbor(s) ordered by h: ${added.join(', ')}.`
          : `Expanded ${current.node} (h=${current.h}, g=${current.g}). No new undiscovered neighbors.`,
      frontier: openList.map((o) => ({ node: o.node, g: o.g, h: o.h, f: o.f, path: o.path })),
      visited: [...visitedOrder],
      currentPath: current.path,
      consideredNodes: Array.from(consideredMap.values()),
    });
  }

  const totalCost = computePathCost(adj, foundPath);
  const optimalCost = findOptimalCost(adj, start, goal);

  return {
    algorithm: 'HEURISTIC',
    start,
    goal,
    path: foundPath,
    totalCost,
    nodesExpanded: visitedOrder.length,
    expansionOrder: visitedOrder,
    isOptimal: totalCost === optimalCost,
    steps,
  };
}

function runUniformCostSearch(adj: AdjacencyList, start: string, goal: string): SearchResult {
  interface OpenItem {
    node: string;
    g: number;
    h: number;
    f: number;
    path: string[];
  }

  let openList: OpenItem[] = [{ node: start, g: 0, h: 0, f: 0, path: [start] }];
  const bestG: Record<string, number> = { [start]: 0 };
  const closedSet = new Set<string>();
  const visitedOrder: string[] = [];
  const consideredMap = new Map<string, ConsideredNodeRow>();
  consideredMap.set(start, { node: start, g: 0, h: 0, f: 0, status: 'OPEN' });

  const steps: SearchStep[] = [];
  let foundPath: string[] = [];

  steps.push({
    stepNumber: 1,
    currentNode: null,
    action: 'Initialize Priority Queue',
    note: `Initialize Uniform Cost Search (UCS) priority queue with ${start} (g=0).`,
    frontier: openList.map((o) => ({ node: o.node, g: o.g, f: o.f, path: o.path })),
    visited: [],
    currentPath: [],
    consideredNodes: Array.from(consideredMap.values()),
  });

  while (openList.length > 0) {
    openList.sort((a, b) => a.g - b.g);
    const current = openList.shift()!;
    if (closedSet.has(current.node)) continue;

    closedSet.add(current.node);
    visitedOrder.push(current.node);

    if (current.node === goal) {
      foundPath = current.path;
      consideredMap.set(current.node, {
        node: current.node,
        g: current.g,
        h: 0,
        f: current.g,
        status: 'GOAL',
      });
      steps.push({
        stepNumber: steps.length + 1,
        currentNode: current.node,
        action: `Goal Reached (${goal})`,
        note: `Popped ${current.node} with lowest path cost g=${current.g}. Goal reached!`,
        frontier: openList.map((o) => ({ node: o.node, g: o.g, f: o.f, path: o.path })),
        visited: [...visitedOrder],
        currentPath: foundPath,
        consideredNodes: Array.from(consideredMap.values()),
      });
      break;
    }

    consideredMap.set(current.node, {
      node: current.node,
      g: current.g,
      h: 0,
      f: current.g,
      status: 'CLOSED',
    });

    const updates: string[] = [];
    for (const edge of adj[current.node] || []) {
      if (closedSet.has(edge.to)) continue;
      const g = current.g + edge.cost;

      if (bestG[edge.to] === undefined || g < bestG[edge.to]) {
        bestG[edge.to] = g;
        openList = openList.filter((o) => o.node !== edge.to);
        openList.push({
          node: edge.to,
          g,
          h: 0,
          f: g,
          path: [...current.path, edge.to],
        });
        consideredMap.set(edge.to, { node: edge.to, g, h: 0, f: g, status: 'OPEN' });
        updates.push(`${edge.to}(g=${g})`);
      }
    }

    openList.sort((a, b) => a.g - b.g);

    steps.push({
      stepNumber: steps.length + 1,
      currentNode: current.node,
      action: `Expand ${current.node} (g=${current.g})`,
      note:
        updates.length > 0
          ? `Expanded ${current.node} (g=${current.g}). Updated priority queue: ${updates.join(', ')}.`
          : `Expanded ${current.node} (g=${current.g}). No lower-cost neighbors added.`,
      frontier: openList.map((o) => ({ node: o.node, g: o.g, f: o.f, path: o.path })),
      visited: [...visitedOrder],
      currentPath: current.path,
      consideredNodes: Array.from(consideredMap.values()),
    });
  }

  const totalCost = computePathCost(adj, foundPath);
  const optimalCost = findOptimalCost(adj, start, goal);

  return {
    algorithm: 'UCS',
    start,
    goal,
    path: foundPath,
    totalCost,
    nodesExpanded: visitedOrder.length,
    expansionOrder: visitedOrder,
    isOptimal: totalCost === optimalCost,
    steps,
  };
}

export function executeSearch(params: {
  algorithm: SearchAlgorithm;
  nodes: GraphNodeRecord[];
  edges: GraphEdgeRecord[];
  start: string;
  goal: string;
}): SearchResult {
  const { algorithm, nodes, edges, start, goal } = params;
  const { adj, heuristics } = buildAdjacency(nodes, edges);

  switch (algorithm) {
    case 'BFS':
      return runBFS(adj, start, goal);
    case 'DFS':
      return runDFS(adj, start, goal);
    case 'UCS':
      return runUniformCostSearch(adj, start, goal);
    case 'ASTAR':
      return runAStar(adj, heuristics, start, goal);
    case 'HEURISTIC':
      return runHeuristicSearch(adj, heuristics, start, goal);
  }
}
