import type { PrismaClient, Task, Agent } from '@prisma/client';

export type TaskState = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export const STATE_LABELS: Record<TaskState, string> = {
  A: 'Task Received',
  B: 'Agent Assigned',
  C: 'Draft Prepared',
  D: 'Waiting for Human Approval',
  E: 'Approved',
  F: 'Action Executed',
  G: 'Rejected / Needs Revision',
  H: 'Audit Logged',
};

/**
 * Generates a structured template draft based on the assigned agent type,
 * task title, description, version number, and optional rejection note.
 */
export function generateDraft(params: {
  agentType: string;
  agentName: string;
  title: string;
  description: string;
  version: number;
  revisionNote?: string;
}): string {
  const { agentType, agentName, title, description, version, revisionNote } = params;
  const revisionBanner =
    version > 1 && revisionNote
      ? `\n[Revision v${version} — Addressed feedback: "${revisionNote}"]\n`
      : '';

  switch (agentType) {
    case 'EMAIL':
      return (
        `EMAIL DRAFT (v${version})${revisionBanner}\n` +
        `Subject: ${title}\n\n` +
        `Hello,\n\n` +
        `Regarding: ${description || title}\n\n` +
        `Please find the prepared update and recommended next steps attached for your review.\n\n` +
        `Best regards,\n` +
        `${agentName} (Oryntra)`
      );
    case 'WHATSAPP':
      return (
        `WHATSAPP MESSAGE DRAFT (v${version})${revisionBanner}\n` +
        `Hi there! Update from Oryntra regarding "${title}": ` +
        `${description || 'Everything is on track.'} Let us know if you need any changes.`
      );
    case 'MEETING':
      return (
        `MEETING AGENDA & INVITE DRAFT (v${version})${revisionBanner}\n` +
        `Title: ${title}\n` +
        `Duration: 45 minutes\n` +
        `Objective: ${description || 'Align on action items and milestones.'}\n` +
        `Agenda:\n1. Context & Status Review\n2. Key Decisions\n3. Action Owners & Timeline`
      );
    case 'BRIEFING':
      return (
        `EXECUTIVE BRIEFING DRAFT (v${version})${revisionBanner}\n` +
        `Topic: ${title}\n\n` +
        `Executive Summary:\n${description || 'Operational metrics remain within target thresholds.'}\n\n` +
        `Prepared by: ${agentName}`
      );
    case 'ACCOUNTING':
      return (
        `ACCOUNTING WORKPAPER DRAFT (v${version})${revisionBanner}\n` +
        `Item: ${title}\n` +
        `Details: ${description || 'Financial transaction prepared for verification.'}\n` +
        `Compliance Check: Requires human sign-off prior to execution.`
      );
    default:
      return `DRAFT (v${version})${revisionBanner}\n${title}\n\n${description}`;
  }
}

type Actor = {
  id: string;
  type: 'USER' | 'AGENT' | 'SYSTEM';
  name: string;
  userId?: string | null;
};

interface TransitionSpec {
  toState: TaskState;
  action: string;
  note: string;
  actor: Actor;
  nextDraft?: string;
  nextDraftVersion?: number;
  nextStatus: string;
}

function getStatusForState(state: TaskState): string {
  if (state === 'H') return 'COMPLETED';
  if (state === 'D') return 'WAITING_APPROVAL';
  if (state === 'G') return 'REJECTED';
  return 'IN_PROGRESS';
}

/**
 * Computes the single next allowed state transition for /advance.
 * State D cannot be advanced via /advance (must use /approve or /reject).
 * State H is terminal.
 */
export function computeNextAdvanceTransition(
  task: Task & { agent: Agent },
  rejectionNote?: string
): TransitionSpec {
  const state = task.currentState as TaskState;

  switch (state) {
    case 'A':
      return {
        toState: 'B',
        action: 'ASSIGN_AGENT',
        note: `Assigned to ${task.agent.name}`,
        actor: { id: 'SYSTEM', type: 'SYSTEM', name: 'Oryntra Router' },
        nextStatus: getStatusForState('B'),
      };
    case 'B': {
      const draft = generateDraft({
        agentType: task.agent.type,
        agentName: task.agent.name,
        title: task.title,
        description: task.description,
        version: task.draftVersion,
      });
      return {
        toState: 'C',
        action: 'PREPARE_DRAFT',
        note: `Draft v${task.draftVersion} prepared by ${task.agent.name}`,
        actor: { id: task.agent.id, type: 'AGENT', name: task.agent.name },
        nextDraft: draft,
        nextStatus: getStatusForState('C'),
      };
    }
    case 'C':
      if (task.isSensitive) {
        return {
          toState: 'D',
          action: 'REQUEST_APPROVAL',
          note: 'Sensitive task paused for human approval',
          actor: { id: 'SYSTEM', type: 'SYSTEM', name: 'Approval Gate' },
          nextStatus: getStatusForState('D'),
        };
      }
      return {
        toState: 'F',
        action: 'EXECUTE_ACTION',
        note: 'Non-sensitive task executed automatically',
        actor: { id: task.agent.id, type: 'AGENT', name: task.agent.name },
        nextStatus: getStatusForState('F'),
      };
    case 'D':
      throw new WorkflowTransitionError(
        'Task is waiting for human approval at state D. Use /approve or /reject.'
      );
    case 'E':
      return {
        toState: 'F',
        action: 'EXECUTE_ACTION',
        note: 'Approved task executed by agent',
        actor: { id: task.agent.id, type: 'AGENT', name: task.agent.name },
        nextStatus: getStatusForState('F'),
      };
    case 'F':
      return {
        toState: 'H',
        action: 'LOG_AUDIT',
        note: 'Execution completed and recorded in audit log',
        actor: { id: 'SYSTEM', type: 'SYSTEM', name: 'Oryntra Audit Engine' },
        nextStatus: getStatusForState('H'),
      };
    case 'G': {
      const nextVersion = task.draftVersion + 1;
      const revisedDraft = generateDraft({
        agentType: task.agent.type,
        agentName: task.agent.name,
        title: task.title,
        description: task.description,
        version: nextVersion,
        revisionNote: rejectionNote || 'Revised per reviewer feedback',
      });
      return {
        toState: 'C',
        action: 'REVISE_DRAFT',
        note: `Revised draft to v${nextVersion}${rejectionNote ? `: ${rejectionNote}` : ''}`,
        actor: { id: task.agent.id, type: 'AGENT', name: task.agent.name },
        nextDraft: revisedDraft,
        nextDraftVersion: nextVersion,
        nextStatus: getStatusForState('C'),
      };
    }
    case 'H':
      throw new WorkflowTransitionError('Task has already reached goal state H (Audit Logged).');
    default:
      throw new WorkflowTransitionError(`Invalid task state: ${task.currentState}`);
  }
}

export class WorkflowTransitionError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'WorkflowTransitionError';
  }
}

/**
 * Runs transitions until the task naturally pauses (at D for approval) or completes (at H).
 */
export async function runAutoWorkflowFromCurrentState(
  tx: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>,
  initialTask: Task & { agent: Agent },
  rejectionNote?: string
) {
  let current = initialTask;

  // Guard against infinite loops (max 10 steps in one auto-run)
  for (let step = 0; step < 10; step++) {
    if (current.currentState === 'D' || current.currentState === 'H') {
      break;
    }

    const spec = computeNextAdvanceTransition(current, rejectionNote);
    const prevState = current.currentState;

    const updated = await tx.task.update({
      where: { id: current.id },
      data: {
        currentState: spec.toState,
        status: spec.nextStatus,
        ...(spec.nextDraft !== undefined ? { draft: spec.nextDraft } : {}),
        ...(spec.nextDraftVersion !== undefined ? { draftVersion: spec.nextDraftVersion } : {}),
      },
      include: { agent: true },
    });

    await tx.auditLog.create({
      data: {
        taskId: updated.id,
        fromState: prevState,
        toState: spec.toState,
        action: spec.action,
        note: spec.note,
        actorId: spec.actor.id,
        actorType: spec.actor.type,
        actorName: spec.actor.name,
        userId: spec.actor.userId ?? null,
      },
    });

    current = updated;
  }

  return current;
}
