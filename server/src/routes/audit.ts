import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { taskId } = req.query;
    const where: Record<string, unknown> = {};
    if (typeof taskId === 'string' && taskId.trim() !== '' && taskId !== 'ALL') {
      where.taskId = taskId.trim();
    }

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        task: {
          select: {
            id: true,
            title: true,
            currentState: true,
            agent: { select: { id: true, name: true } },
          },
        },
      },
    });

    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;
