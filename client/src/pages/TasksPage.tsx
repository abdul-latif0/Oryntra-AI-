import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Play,
  FastForward,
  FileText,
  Clock,
  Filter,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { ALL_STATES, STATE_META, formatDateTime } from '../lib/states';
import { useToast } from '../context/ToastContext';
import StateBadge from '../components/StateBadge';
import TaskStateTracker from '../components/TaskStateTracker';
import type { AgentSummary, TaskItem } from '../types';

export default function TasksPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  // Filters
  const [filterState, setFilterState] = useState<string>('ALL');
  const [filterAgentId, setFilterAgentId] = useState<string>(
    searchParams.get('agentId') || 'ALL'
  );
  const [filterSensitive, setFilterSensitive] = useState<string>('ALL');

  // Create Form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [agentId, setAgentId] = useState('');
  const [isSensitive, setIsSensitive] = useState(false);
  const [creating, setCreating] = useState(false);

  // Approval / Rejection state
  const [approveNote, setApproveNote] = useState('');
  const [rejectNote, setRejectNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const selectedCreateAgent = agents.find((a) => a.id === agentId);
  const isAccountingSelected = Boolean(selectedCreateAgent?.isSensitiveDefault);

  const fetchTaskDetail = useCallback(async (taskId: string) => {
    setDetailLoading(true);
    try {
      const res = await api.get<{ task: TaskItem }>(`/tasks/${taskId}`);
      setSelectedTask(res.data.task);
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not load task details.'), 'error');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  const fetchTasksAndAgents = useCallback(async (overrideTaskId?: string) => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (filterState !== 'ALL') params.state = filterState;
      if (filterAgentId !== 'ALL') params.agentId = filterAgentId;
      if (filterSensitive !== 'ALL') params.sensitive = filterSensitive;

      const [agentsRes, tasksRes] = await Promise.all([
        api.get<{ agents: AgentSummary[] }>('/agents'),
        api.get<{ tasks: TaskItem[] }>('/tasks', { params }),
      ]);

      setAgents(agentsRes.data.agents);
      setTasks(tasksRes.data.tasks);

      if (!agentId && agentsRes.data.agents.length > 0) {
        const first = agentsRes.data.agents[0];
        setAgentId(first.id);
        setIsSensitive(first.isSensitiveDefault);
      }

      const paramTaskId = overrideTaskId ?? searchParams.get('taskId');
      const hasActiveFilters =
        filterState !== 'ALL' || filterAgentId !== 'ALL' || filterSensitive !== 'ALL';
      const paramInFilteredList = paramTaskId
        ? tasksRes.data.tasks.some((t) => t.id === paramTaskId)
        : false;

      if (paramTaskId && (!hasActiveFilters || paramInFilteredList)) {
        await fetchTaskDetail(paramTaskId);
      } else if (tasksRes.data.tasks.length > 0) {
        const currentStillExists = selectedTask
          ? tasksRes.data.tasks.find((t) => t.id === selectedTask.id)
          : null;
        const targetId = currentStillExists?.id || tasksRes.data.tasks[0].id;
        await fetchTaskDetail(targetId);
      } else {
        setSelectedTask(null);
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load tasks.'), 'error');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterState, filterAgentId, filterSensitive]);

  useEffect(() => {
    fetchTasksAndAgents();
  }, [fetchTasksAndAgents]);

  function clearTaskParamIfPresent() {
    if (searchParams.has('taskId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('taskId');
      setSearchParams(next, { replace: true });
    }
  }

  function handleSelectAgentInForm(newAgentId: string) {
    setAgentId(newAgentId);
    const chosen = agents.find((a) => a.id === newAgentId);
    if (chosen?.isSensitiveDefault) {
      setIsSensitive(true);
    } else {
      setIsSensitive(false);
    }
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!agentId) return;
    setCreating(true);
    try {
      const res = await api.post<{ task: TaskItem }>('/tasks', {
        title,
        description,
        agentId,
        isSensitive: isAccountingSelected ? true : isSensitive,
      });

      const created = res.data.task;
      showToast(
        created.currentState === 'D'
          ? `Task "${created.title}" prepared and paused at D for approval.`
          : `Task "${created.title}" completed automatically (A → B → C → F → H).`
      );
      setTitle('');
      setDescription('');
      setShowCreateForm(false);
      setSearchParams({ taskId: created.id });
      await fetchTasksAndAgents(created.id);
      setSelectedTask(created);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to create task.'), 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleAdvance(mode: 'step' | 'auto') {
    if (!selectedTask) return;
    setActionBusy(true);
    try {
      const res = await api.post<{ task: TaskItem }>(`/tasks/${selectedTask.id}/advance`, { mode });
      setSelectedTask(res.data.task);
      showToast(`Task moved to state ${res.data.task.currentState} (${STATE_META[res.data.task.currentState].label}).`);
      await fetchTasksAndAgents();
    } catch (err) {
      showToast(getErrorMessage(err, 'Cannot advance task.'), 'error');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleApprove() {
    if (!selectedTask) return;
    setActionBusy(true);
    try {
      const res = await api.post<{ task: TaskItem }>(`/tasks/${selectedTask.id}/approve`, {
        note: approveNote.trim() || undefined,
      });
      setApproveNote('');
      setSelectedTask(res.data.task);
      showToast('Task approved and executed (D → E → F → H).');
      await fetchTasksAndAgents();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to approve task.'), 'error');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReject(e: FormEvent) {
    e.preventDefault();
    if (!selectedTask) return;
    if (!rejectNote.trim()) {
      showToast('Please enter a rejection reason before rejecting.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      const res = await api.post<{ task: TaskItem }>(`/tasks/${selectedTask.id}/reject`, {
        note: rejectNote.trim(),
      });
      setRejectNote('');
      setSelectedTask(res.data.task);
      showToast(
        `Task rejected and revised to Draft v${res.data.task.draftVersion} (D → G → C → ${res.data.task.currentState}).`,
        'info'
      );
      await fetchTasksAndAgents();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to reject task.'), 'error');
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tasks</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Create tasks, review agent drafts, approve or reject sensitive tasks, and inspect A–H audit trails.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          <span>{showCreateForm ? 'Close Form' : 'New Task'}</span>
        </button>
      </div>

      {/* Create Task Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTask}
          className="rounded-xl border border-indigo-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">Create New AI Employee Task</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Normal tasks execute automatically (A → B → C → F → H). Sensitive tasks pause at state D for human approval.
          </p>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="task-title" className="block text-xs font-semibold text-slate-700">
                Task Title *
              </label>
              <input
                id="task-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Send Q3 Renewal Proposal to Client"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="task-agent" className="block text-xs font-semibold text-slate-700">
                Assign AI Agent *
              </label>
              <select
                id="task-agent"
                value={agentId}
                onChange={(e) => handleSelectAgentInForm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} {a.isSensitiveDefault ? '(Always Sensitive)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="task-desc" className="block text-xs font-semibold text-slate-700">
                Description / Instructions
              </label>
              <textarea
                id="task-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide context, recipients, amounts, or agenda points..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isAccountingSelected ? true : isSensitive}
                    disabled={isAccountingSelected}
                    onChange={(e) => setIsSensitive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed"
                  />
                  <div>
                    <span className="text-sm font-semibold text-slate-800">
                      Sensitive Task (Requires Human Approval)
                    </span>
                    <p className="text-xs text-slate-500">
                      {isAccountingSelected
                        ? 'Locked to Yes: Accounting Agent tasks are always sensitive and require human approval.'
                        : 'When enabled, the workflow stops at state D until you approve or reject.'}
                    </p>
                  </div>
                </label>
                {isAccountingSelected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Locked by Accounting Policy
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {creating ? 'Creating & Running...' : 'Create Task'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Filter className="h-3.5 w-3.5" />
          Filters
        </div>

        <select
          aria-label="Filter by state"
          value={filterState}
          onChange={(e) => {
            clearTaskParamIfPresent();
            setFilterState(e.target.value);
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="ALL">All States (A–H)</option>
          {ALL_STATES.map((s) => (
            <option key={s} value={s}>
              {s} — {STATE_META[s].label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by agent"
          value={filterAgentId}
          onChange={(e) => {
            clearTaskParamIfPresent();
            setFilterAgentId(e.target.value);
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="ALL">All Agents</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by sensitivity"
          value={filterSensitive}
          onChange={(e) => {
            clearTaskParamIfPresent();
            setFilterSensitive(e.target.value);
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="ALL">All Sensitivity</option>
          <option value="true">Sensitive Only</option>
          <option value="false">Non-Sensitive Only</option>
        </select>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Task List */}
        <div className="space-y-2.5 lg:col-span-5">
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No tasks match the current filters.
            </div>
          ) : (
            tasks.map((task) => {
              const isSelected = selectedTask?.id === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => {
                    setSearchParams({ taskId: task.id });
                    fetchTaskDetail(task.id);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-100'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-900">{task.title}</div>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      v{task.draftVersion}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StateBadge state={task.currentState} />
                    <span className="text-xs text-slate-500">{task.agent.name}</span>
                    {task.isSensitive && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        <ShieldAlert className="h-3 w-3" />
                        Sensitive
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-[11px] text-slate-400">
                    Updated {formatDateTime(task.updatedAt)}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Task Detail View */}
        <div className="lg:col-span-7">
          {detailLoading ? (
            <div className="h-96 animate-pulse rounded-xl bg-slate-200" />
          ) : !selectedTask ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Select a task on the left to inspect its draft, state tracker, and audit log.
            </div>
          ) : (
            <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
              {/* Task Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StateBadge state={selectedTask.currentState} />
                    {selectedTask.isSensitive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Sensitive / Approval Required
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-xl font-bold text-slate-900">{selectedTask.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {selectedTask.description || 'No additional description provided.'}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div className="font-semibold text-slate-700">{selectedTask.agent.name}</div>
                  <div>Draft Version: v{selectedTask.draftVersion}</div>
                </div>
              </div>

              {/* A-H State Tracker */}
              <TaskStateTracker
                currentState={selectedTask.currentState}
                isSensitive={selectedTask.isSensitive}
                auditLogs={selectedTask.auditLogs}
              />

              {/* Workflow Controls */}
              {selectedTask.currentState === 'D' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span>Human Approval Gate (State D)</span>
                  </div>
                  <p className="mt-1 text-xs text-amber-800">
                    Review the draft below. Approving executes D → E → F → H. Rejecting moves D → G → C, increments draft version, and requests approval again.
                  </p>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2 rounded-lg border border-emerald-200 bg-white p-3">
                      <input
                        type="text"
                        value={approveNote}
                        onChange={(e) => setApproveNote(e.target.value)}
                        placeholder="Optional approval note..."
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleApprove}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Approve &amp; Execute</span>
                      </button>
                    </div>

                    <form
                      onSubmit={handleReject}
                      className="space-y-2 rounded-lg border border-rose-200 bg-white p-3"
                    >
                      <input
                        type="text"
                        required
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="Reason for rejection (required)..."
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs focus:border-rose-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>Reject &amp; Revise Draft</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {selectedTask.currentState !== 'D' && selectedTask.currentState !== 'H' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                  <div className="text-xs text-indigo-900">
                    <span className="font-semibold">Workflow Ready:</span> Task is currently at{' '}
                    <strong>
                      {selectedTask.currentState} — {STATE_META[selectedTask.currentState].label}
                    </strong>
                    .
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleAdvance('step')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Advance 1 Step</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleAdvance('auto')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      <span>Auto-Run</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Current Draft */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <FileText className="h-3.5 w-3.5" />
                    <span>Agent Draft</span>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    Version {selectedTask.draftVersion}
                  </span>
                </div>
                <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  {selectedTask.draft || '(Draft not prepared yet — advance task from state B to C.)'}
                </pre>
              </div>

              {/* Per-Task Audit Trail */}
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Task Audit History ({selectedTask.auditLogs?.length || 0} transitions)
                </h3>
                <div className="space-y-2">
                  {(selectedTask.auditLogs || []).map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                            {log.fromState ? `${log.fromState} → ${log.toState}` : `→ ${log.toState}`}
                          </span>
                          <span className="font-semibold text-slate-900">{log.action}</span>
                          <span className="text-slate-500">by {log.actorName}</span>
                        </div>
                        {log.note && <p className="text-slate-600">{log.note}</p>}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
