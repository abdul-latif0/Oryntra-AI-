import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

router.get('/', async (_req, res, next) => {
  try {
    const [nodes, edges] = await Promise.all([
      prisma.graphNode.findMany({ orderBy: { code: 'asc' } }),
      prisma.graphEdge.findMany({ orderBy: [{ fromCode: 'asc' }, { order: 'asc' }] }),
    ]);

    res.json({
      nodes,
      edges,
      start: nodes.find((n) => n.isInitial)?.code || 'A',
      goal: nodes.find((n) => n.isGoal)?.code || 'H',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
