import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { executeSearch } from '../services/search';

const router = Router();

router.use(requireAuth);

const searchSchema = z.object({
  algorithm: z.enum(['BFS', 'DFS', 'UCS', 'ASTAR', 'HEURISTIC']),
  start: z.string().min(1).default('A'),
  goal: z.string().min(1).default('H'),
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = searchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid search parameters.' });
      return;
    }

    const { algorithm, start, goal } = parsed.data;
    const [nodes, edges] = await Promise.all([
      prisma.graphNode.findMany({ orderBy: { code: 'asc' } }),
      prisma.graphEdge.findMany({ orderBy: [{ fromCode: 'asc' }, { order: 'asc' }] }),
    ]);

    const nodeCodes = new Set(nodes.map((n) => n.code));
    if (!nodeCodes.has(start) || !nodeCodes.has(goal)) {
      res.status(400).json({ error: 'Invalid start or goal node code.' });
      return;
    }

    const result = executeSearch({
      algorithm,
      nodes,
      edges,
      start,
      goal,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
