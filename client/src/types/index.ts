import type { StateCode } from '../lib/states';

export interface AgentSummary {
  id: string;
  name: string;
  type: string;
  description: string;
  isSensitiveDefault: boolean;
  status: string;
  taskCount: number;
  workload: {
    inProgress: number;
    waitingApproval: number;
    completed: number;
    active: number;
  };
}

export interface AuditLogItem {
  id: string;
  taskId: string;
  fromState: StateCode | null;
  toState: StateCode;
  action: string;
  note: string;
  actorId: string;
  actorType: string;
  actorName: string;
  createdAt: string;
  task?: {
    id: string;
    title: string;
    currentState?: StateCode;
    agent?: { id: string; name: string };
  };
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  agentId: string;
  agent: {
    id: string;
    name: string;
    type: string;
    isSensitiveDefault: boolean;
    status: string;
  };
  createdById: string;
  createdBy?: {
    id: string;
    name: string;
    email?: string;
  };
  isSensitive: boolean;
  currentState: StateCode;
  draft: string;
  draftVersion: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  auditLogs?: AuditLogItem[];
  _count?: { auditLogs: number };
}

export interface DashboardData {
  stats: {
    totalTasks: number;
    inProgress: number;
    waitingApproval: number;
    completedTasks: number;
  };
  agents: Array<{
    id: string;
    name: string;
    type: string;
    status: string;
    isSensitiveDefault: boolean;
    taskCount: number;
    waitingApproval: number;
    completed: number;
  }>;
  recentTasks: TaskItem[];
  recentAudit: AuditLogItem[];
}

export interface GraphNodeData {
  code: StateCode;
  label: string;
  description: string;
  heuristic: number;
  isInitial: boolean;
  isGoal: boolean;
}

export interface GraphEdgeData {
  id: string;
  fromCode: StateCode;
  toCode: StateCode;
  cost: number;
  order: number;
}

export interface GraphResponse {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  start: StateCode;
  goal: StateCode;
}

export type SearchAlgorithm = 'BFS' | 'DFS' | 'UCS' | 'ASTAR' | 'HEURISTIC';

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
