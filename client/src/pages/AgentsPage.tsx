import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, ShieldAlert, CheckCircle2, ArrowRight, RefreshCw } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import type { AgentSummary } from '../types';

export default function AgentsPage() {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadAgents() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<{ agents: AgentSummary[] }>('/agents');
      setAgents(res.data.agents);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load agents.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAgents();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">AI Agents</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            All 5 specialized Oryntra agents, sensitivity policies, and live workload from the database.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAgents}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((agent) => (
            <div
              key={agent.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Bot className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">{agent.name}</h2>
                      <span className="font-mono text-[11px] font-medium text-slate-400">
                        {agent.type}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    {agent.status}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-600">{agent.description}</p>

                <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Sensitivity Rule
                  </div>
                  {agent.isSensitiveDefault ? (
                    <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                      <ShieldAlert className="h-4 w-4 text-amber-600" />
                      <span>Always Sensitive — Human approval required on every task</span>
                    </div>
                  ) : (
                    <div className="mt-1 text-xs text-slate-600">
                      Configurable per task (executes automatically unless marked sensitive)
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-50 p-2">
                    <div className="text-lg font-bold text-slate-900">{agent.taskCount}</div>
                    <div className="text-[11px] text-slate-500">Total</div>
                  </div>
                  <div className="rounded-lg bg-amber-50 p-2">
                    <div className="text-lg font-bold text-amber-700">
                      {agent.workload.waitingApproval}
                    </div>
                    <div className="text-[11px] text-amber-700">At Gate D</div>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-2">
                    <div className="text-lg font-bold text-emerald-700">
                      {agent.workload.completed}
                    </div>
                    <div className="text-[11px] text-emerald-700">Done (H)</div>
                  </div>
                </div>

                <Link
                  to={`/tasks?agentId=${agent.id}`}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>View Agent Tasks</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
