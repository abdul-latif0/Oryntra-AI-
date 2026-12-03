import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth';
import {
  computeNextAdvanceTransition,
  runAutoWorkflowFromCurrentState,
  WorkflowTransitionError,
} from '../services/workflow';

const router = Router();

router.use(requireAuth);

const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title must be at least 2 characters.').max(200),
  description: z.string().trim().max(2000).optional().default(''),
  agentId: z.string().min(1, 'Please select an agent.'),
  isSensitive: z.boolean().optional().default(false),
  autoAdvance: z.boolean().optional().default(true),
});

const rejectSchema = z.object({
  note: z.string().trim().min(2, 'Please provide a rejection reason / revision note.').max(1000),
});

const approveSchema = z.object({
  note: z.string().trim().max(1000).optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const { state, agentId, sensitive } = req.query;

    const where: Record<string, unknown> = {};
    if (typeof state === 'string' && state.trim() !== '' && state !== 'ALL') {
      where.currentState = state.trim().toUpperCase();
    }
    if (typeof agentId === 'string' && agentId.trim() !== '' && agentId !== 'ALL') {
      where.agentId = agentId.trim();
    }
    if (sensitive === 'true') {
      where.isSensitive = true;
    } else if (sensitive === 'false') {
      where.isSensitive = false;
    }

    const tasks = await prisma.task.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        agent: true,
        createdBy: { select: { id: true, name: true, email: true } },
        _count: { select: { auditLogs: true } },
      },
    });

    res.json({ tasks });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task input.' });
      return;
    }

    const { title, description, agentId, isSensitive, autoAdvance } = parsed.data;
    const [agent, creator] = await Promise.all([
      prisma.agent.findUnique({ where: { id: agentId } }),
      prisma.user.findUnique({ where: { id: req.user!.userId }, select: { id: true } }),
    ]);
    if (!creator) {
      res.status(401).json({ error: 'Session is no longer valid. Please log in again.' });
      return;
    }
    if (!agent) {
      res.status(404).json({ error: 'Selected agent was not found.' });
      return;
    }

    // Accounting agent tasks are ALWAYS sensitive
    const effectiveSensitive = agent.isSensitiveDefault ? true : isSensitive;

    const result = await prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          title,
          description,
          agentId: agent.id,
          createdById: req.user!.userId,
          isSensitive: effectiveSensitive,
          currentState: 'A',
          draft: '',
          draftVersion: 1,
          status: 'IN_PROGRESS',
        },
        include: { agent: true },
      });

      await tx.auditLog.create({
        data: {
          taskId: created.id,
          fromState: null,
          toState: 'A',
          action: 'TASK_RECEIVED',
          note: effectiveSensitive
            ? `Task created (Sensitive${agent.isSensitiveDefault ? ' — Accounting rule' : ''})`
            : 'Task created (Normal)',
          actorId: req.user!.userId,
          actorType: 'USER',
          actorName: req.user!.name,
          userId: req.user!.userId,
        },
      });

      const finalTask = autoAdvance ? await runAutoWorkflowFromCurrentState(tx, created) : created;

      return tx.task.findUnique({
        where: { id: finalTask.id },
        include: {
          agent: true,
          createdBy: { select: { id: true, name: true, email: true } },
          auditLogs: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    res.status(201).json({ task: result });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: String(req.params.id) },
      include: {
        agent: true,
        createdBy: { select: { id: true, name: true, email: true } },
        auditLogs: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    res.json({ task });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/advance', async (req: AuthenticatedRequest, res, next) => {
  try {
    const mode = req.body?.mode === 'auto' ? 'auto' : 'step';

    const existing = await prisma.task.findUnique({
      where: { id: String(req.params.id) },
      include: { agent: true },
    });
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const updatedTask = await prisma.$transaction(async (tx) => {
      if (mode === 'auto') {
        if (existing.currentState === 'D' || existing.currentState === 'H') {
          computeNextAdvanceTransition(existing);
        }
        await runAutoWorkflowFromCurrentState(tx, existing);
      } else {
        const spec = computeNextAdvanceTransition(existing);
        const updated = await tx.task.update({
          where: { id: existing.id },
          data: {
            currentState: spec.toState,
            status: spec.nextStatus,
            ...(spec.nextDraft !== undefined ? { draft: spec.nextDraft } : {}),
            ...(spec.nextDraftVersion !== undefined ? { draftVersion: spec.nextDraftVersion } : {}),
          },
        });
        await tx.auditLog.create({
          data: {
            taskId: updated.id,
            fromState: existing.currentState,
            toState: spec.toState,
            action: spec.action,
            note: spec.note,
            actorId: spec.actor.id,
            actorType: spec.actor.type,
            actorName: spec.actor.name,
            userId: spec.actor.userId ?? null,
          },
        });
      }

      return tx.task.findUnique({
        where: { id: existing.id },
        include: {
          agent: true,
          createdBy: { select: { id: true, name: true, email: true } },
          auditLogs: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    res.json({ task: updatedTask });
  } catch (err) {
    if (err instanceof WorkflowTransitionError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    next(err);
  }
});

router.post('/:id/approve', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = approveSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid approval payload.' });
      return;
    }

    const existing = await prisma.task.findUnique({
      where: { id: String(req.params.id) },
      include: { agent: true },
    });
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    if (existing.currentState !== 'D') {
      res.status(400).json({
        error: `Cannot approve task in state ${existing.currentState}. Task must be in state D (Waiting for Human Approval).`,
      });
      return;
    }

    const approvalNote = parsed.data.note?.trim() || 'Approved by human reviewer';

    const updatedTask = await prisma.$transaction(async (tx) => {
      // D -> E (Approved)
      const atE = await tx.task.update({
        where: { id: existing.id },
        data: { currentState: 'E', status: 'IN_PROGRESS' },
        include: { agent: true },
      });
      await tx.auditLog.create({
        data: {
          taskId: existing.id,
          fromState: 'D',
          toState: 'E',
          action: 'APPROVE',
          note: approvalNote,
          actorId: req.user!.userId,
          actorType: 'USER',
          actorName: req.user!.name,
          userId: req.user!.userId,
        },
      });

      // E -> F -> H automatically
      await runAutoWorkflowFromCurrentState(tx, atE);

      return tx.task.findUnique({
        where: { id: existing.id },
        include: {
          agent: true,
          createdBy: { select: { id: true, name: true, email: true } },
          auditLogs: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    res.json({ task: updatedTask });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reject', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = rejectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Rejection reason is required.' });
      return;
    }

    const existing = await prisma.task.findUnique({
      where: { id: String(req.params.id) },
      include: { agent: true },
    });
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    if (existing.currentState !== 'D') {
      res.status(400).json({
        error: `Cannot reject task in state ${existing.currentState}. Task must be in state D (Waiting for Human Approval).`,
      });
      return;
    }

    const rejectionNote = parsed.data.note;

    const updatedTask = await prisma.$transaction(async (tx) => {
      // D -> G (Rejected / Needs Revision)
      const atG = await tx.task.update({
        where: { id: existing.id },
        data: { currentState: 'G', status: 'REJECTED' },
        include: { agent: true },
      });
      await tx.auditLog.create({
        data: {
          taskId: existing.id,
          fromState: 'D',
          toState: 'G',
          action: 'REJECT',
          note: rejectionNote,
          actorId: req.user!.userId,
          actorType: 'USER',
          actorName: req.user!.name,
          userId: req.user!.userId,
        },
      });

      // G -> C (Revise draft, draftVersion + 1) -> D (if sensitive) or F -> H (if not sensitive)
      await runAutoWorkflowFromCurrentState(tx, atG, rejectionNote);

      return tx.task.findUnique({
        where: { id: existing.id },
        include: {
          agent: true,
          createdBy: { select: { id: true, name: true, email: true } },
          auditLogs: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    res.json({ task: updatedTask });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/audit', async (req, res, next) => {
  try {
    const task = await prisma.task.findUnique({ where: { id: String(req.params.id) } });
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const logs = await prisma.auditLog.findMany({
      where: { taskId: String(req.params.id) },
      orderBy: { createdAt: 'desc' },
      include: {
        task: { select: { id: true, title: true } },
      },
    });

    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;
