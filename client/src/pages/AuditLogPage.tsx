import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Filter, RefreshCw } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { formatDateTime } from '../lib/states';
import StateBadge from '../components/StateBadge';
import type { AuditLogItem, TaskItem } from '../types';

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (selectedTaskId !== 'ALL') params.taskId = selectedTaskId;

      const [auditRes, tasksRes] = await Promise.all([
        api.get<{ logs: AuditLogItem[] }>('/audit', { params }),
        api.get<{ tasks: TaskItem[] }>('/tasks'),
      ]);

      setLogs(auditRes.data.logs);
      setTasks(tasksRes.data.tasks);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load audit log.'));
    } finally {
      setLoading(false);
    }
  }, [selectedTaskId]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Audit Log</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Immutable chronological trail of every task state change, approval, and rejection (newest first).
          </p>
        </div>
        <button
          type="button"
          onClick={loadAudit}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Filter className="h-3.5 w-3.5" />
          <span>Filter by Task</span>
        </div>
        <select
          aria-label="Filter audit logs by task"
          value={selectedTaskId}
          onChange={(e) => setSelectedTaskId(e.target.value)}
          className="min-w-[260px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="ALL">All Tasks ({tasks.length})</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} ({t.currentState})
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-slate-500">{logs.length} log entries</span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        {loading ? (
          <div className="space-y-2 p-6">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No audit entries found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 font-semibold">Time</th>
                  <th className="px-4 py-3 font-semibold">Task</th>
                  <th className="px-4 py-3 font-semibold">From</th>
                  <th className="px-4 py-3 font-semibold">To</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      {log.task ? (
                        <Link
                          to={`/tasks?taskId=${log.task.id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {log.task.title}
                        </Link>
                      ) : (
                        <span className="text-slate-400">Unknown Task</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {log.fromState ? (
                        <StateBadge state={log.fromState} />
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StateBadge state={log.toState} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {log.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {log.actorName}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-600">{log.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
