import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

router.get('/', async (_req, res, next) => {
  try {
    const [tasks, agents, recentAudit] = await Promise.all([
      prisma.task.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          agent: { select: { id: true, name: true, type: true } },
          createdBy: { select: { id: true, name: true } },
        },
      }),
      prisma.agent.findMany({
        orderBy: { createdAt: 'asc' },
        include: {
          tasks: { select: { id: true, currentState: true } },
        },
      }),
      prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          task: { select: { id: true, title: true } },
        },
      }),
    ]);

    const totalTasks = tasks.length;
    const waitingApproval = tasks.filter((t) => t.currentState === 'D').length;
    const completedTasks = tasks.filter((t) => t.currentState === 'H').length;
    const inProgress = tasks.filter((t) => t.currentState !== 'H' && t.currentState !== 'D').length;

    const agentSummaries = agents.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      status: a.status,
      isSensitiveDefault: a.isSensitiveDefault,
      taskCount: a.tasks.length,
      waitingApproval: a.tasks.filter((t) => t.currentState === 'D').length,
      completed: a.tasks.filter((t) => t.currentState === 'H').length,
    }));

    res.json({
      stats: {
        totalTasks,
        inProgress,
        waitingApproval,
        completedTasks,
      },
      agents: agentSummaries,
      recentTasks: tasks.slice(0, 6),
      recentAudit,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
