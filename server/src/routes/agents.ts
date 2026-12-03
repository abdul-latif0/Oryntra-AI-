import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

router.get('/', async (_req, res, next) => {
  try {
    const agents = await prisma.agent.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        tasks: {
          select: { id: true, currentState: true, status: true },
        },
      },
    });

    const formatted = agents.map((a) => {
      const totalTasks = a.tasks.length;
      const inProgress = a.tasks.filter((t) => t.currentState !== 'H' && t.currentState !== 'D').length;
      const waitingApproval = a.tasks.filter((t) => t.currentState === 'D').length;
      const completed = a.tasks.filter((t) => t.currentState === 'H').length;
      return {
        id: a.id,
        name: a.name,
        type: a.type,
        description: a.description,
        isSensitiveDefault: a.isSensitiveDefault,
        status: a.status,
        createdAt: a.createdAt,
        taskCount: totalTasks,
        workload: {
          inProgress,
          waitingApproval,
          completed,
          active: inProgress + waitingApproval,
        },
      };
    });

    res.json({ agents: formatted });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const agent = await prisma.agent.findUnique({
      where: { id: String(req.params.id) },
      include: {
        tasks: {
          orderBy: { updatedAt: 'desc' },
          include: {
            createdBy: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }

    res.json({ agent });
  } catch (err) {
    next(err);
  }
});

export default router;
