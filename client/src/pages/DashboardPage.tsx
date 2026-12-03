import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  Layers,
  ShieldAlert,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatDateTime } from '../lib/states';
import StateBadge from '../components/StateBadge';
import type { DashboardData } from '../types';

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<DashboardData>('/dashboard');
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-medium">{error || 'Unable to load dashboard.'}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Tasks',
      value: data.stats.totalTasks,
      icon: Layers,
      accent: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Tasks In Progress',
      value: data.stats.inProgress,
      icon: Activity,
      accent: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Waiting for Approval',
      value: data.stats.waitingApproval,
      icon: Clock,
      accent: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Completed Tasks',
      value: data.stats.completedTasks,
      icon: CheckCircle2,
      accent: 'bg-emerald-50 text-emerald-600',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Live operational summary across your 5 AI agents and task workflow.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/tasks"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <span>Manage Tasks</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <span className={`rounded-lg p-2 ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900">{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Agents Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">AI Agents</h2>
            <p className="text-xs text-slate-500">Active specialized workforce from database</p>
          </div>
          <Link to="/agents" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
            View all agents →
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {data.agents.map((agent) => (
            <Link
              key={agent.id}
              to={`/tasks?agentId=${agent.id}`}
              className="group rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-indigo-300 hover:bg-white"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                  <Bot className="h-4 w-4" />
                </div>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  {agent.status}
                </span>
              </div>
              <div className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-indigo-600">
                {agent.name}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>{agent.taskCount} tasks</span>
                {agent.isSensitiveDefault && (
                  <span className="inline-flex items-center gap-0.5 font-medium text-amber-700">
                    <ShieldAlert className="h-3 w-3" />
                    Sensitive
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent Tasks & Recent Audit */}
      <div className="grid gap-6 xl:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Tasks</h2>
            <Link to="/tasks" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              View all →
            </Link>
          </div>
          {data.recentTasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No tasks found yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="pb-2.5 pr-3 font-semibold">Task</th>
                    <th className="pb-2.5 pr-3 font-semibold">Agent</th>
                    <th className="pb-2.5 pr-3 font-semibold">State</th>
                    <th className="pb-2.5 font-semibold">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentTasks.map((task) => (
                    <tr key={task.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <Link
                          to={`/tasks?taskId=${task.id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {task.title}
                        </Link>
                        {task.isSensitive && (
                          <span className="ml-2 inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Sensitive
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600">{task.agent.name}</td>
                      <td className="py-3 pr-3">
                        <StateBadge state={task.currentState} />
                      </td>
                      <td className="py-3 text-xs text-slate-500">
                        {formatDateTime(task.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Audit Activity</h2>
            <Link to="/audit" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              Full log →
            </Link>
          </div>
          {data.recentAudit.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No audit entries yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recentAudit.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{entry.action}</span>
                    <span className="font-mono text-[11px] font-semibold text-indigo-600">
                      {entry.fromState ? `${entry.fromState} → ${entry.toState}` : `→ ${entry.toState}`}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-slate-600">
                    {entry.task?.title || 'Task'}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{entry.actorName}</span>
                    <span>{formatDateTime(entry.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
