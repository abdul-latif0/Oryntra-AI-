import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Oryntra database...');

  // 1. Seed Demo User
  const passwordHash = await bcrypt.hash('oryntra123', 10);
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@oryntra.ai' },
    update: {
      name: 'Abdul Latif',
      passwordHash,
      role: 'ADMIN',
    },
    create: {
      name: 'Abdul Latif',
      email: 'demo@oryntra.ai',
      passwordHash,
      role: 'ADMIN',
    },
  });

  // 2. Seed all 5 Agents
  const agentDefs = [
    {
      name: 'Email Agent',
      type: 'EMAIL',
      description: 'Drafts and sends professional business emails, client replies, and follow-ups.',
      isSensitiveDefault: false,
      status: 'ACTIVE',
    },
    {
      name: 'WhatsApp Agent',
      type: 'WHATSAPP',
      description: 'Drafts and sends concise WhatsApp updates, reminders, and customer notifications.',
      isSensitiveDefault: false,
      status: 'ACTIVE',
    },
    {
      name: 'Meeting Agent',
      type: 'MEETING',
      description: 'Schedules meetings, coordinates attendees, and prepares structured agendas.',
      isSensitiveDefault: false,
      status: 'ACTIVE',
    },
    {
      name: 'Briefing Agent',
      type: 'BRIEFING',
      description: 'Prepares executive business briefings, daily summaries, and KPI digests.',
      isSensitiveDefault: false,
      status: 'ACTIVE',
    },
    {
      name: 'Accounting Agent',
      type: 'ACCOUNTING',
      description:
        'Prepares invoices, vendor payments, and financial reconciliations. Always sensitive and requires human approval.',
      isSensitiveDefault: true,
      status: 'ACTIVE',
    },
  ];

  const agentsByType: Record<string, { id: string; name: string }> = {};
  for (const agent of agentDefs) {
    const saved = await prisma.agent.upsert({
      where: { type: agent.type },
      update: {
        name: agent.name,
        description: agent.description,
        isSensitiveDefault: agent.isSensitiveDefault,
        status: agent.status,
      },
      create: agent,
    });
    agentsByType[agent.type] = saved;
  }

  // 3. Seed all 8 Graph Nodes (A-H)
  const nodes = [
    {
      code: 'A',
      label: 'Task Received',
      description: 'Initial state when a user submits a new business task to Oryntra.',
      heuristic: 9,
      isInitial: true,
      isGoal: false,
    },
    {
      code: 'B',
      label: 'Agent Assigned',
      description: 'Oryntra routes and assigns the task to the chosen specialized AI agent.',
      heuristic: 8,
      isInitial: false,
      isGoal: false,
    },
    {
      code: 'C',
      label: 'Draft Prepared',
      description: 'The assigned agent generates or revises a structured draft for the task.',
      heuristic: 3,
      isInitial: false,
      isGoal: false,
    },
    {
      code: 'D',
      label: 'Waiting for Human Approval',
      description: 'Sensitive or accounting tasks pause here until a human approves or rejects.',
      heuristic: 13,
      isInitial: false,
      isGoal: false,
    },
    {
      code: 'E',
      label: 'Approved',
      description: 'Human reviewer approved the sensitive draft for execution.',
      heuristic: 3,
      isInitial: false,
      isGoal: false,
    },
    {
      code: 'F',
      label: 'Action Executed',
      description: 'The agent executes the final approved or non-sensitive action.',
      heuristic: 1,
      isInitial: false,
      isGoal: false,
    },
    {
      code: 'G',
      label: 'Rejected / Needs Revision',
      description: 'Human reviewer rejected the draft with feedback; sent back to C for revision.',
      heuristic: 6,
      isInitial: false,
      isGoal: false,
    },
    {
      code: 'H',
      label: 'Audit Logged',
      description: 'Goal state. Final execution is completed and permanently recorded in the audit log.',
      heuristic: 0,
      isInitial: false,
      isGoal: true,
    },
  ];

  for (const node of nodes) {
    await prisma.graphNode.upsert({
      where: { code: node.code },
      update: node,
      create: node,
    });
  }

  // 4. Seed all 9 Graph Edges (exact costs and order matching the Python dictionary)
  const edges = [
    { fromCode: 'A', toCode: 'B', cost: 1, order: 0 },
    { fromCode: 'B', toCode: 'C', cost: 5, order: 0 },
    { fromCode: 'C', toCode: 'D', cost: 1, order: 0 },
    { fromCode: 'C', toCode: 'F', cost: 2, order: 1 },
    { fromCode: 'D', toCode: 'E', cost: 10, order: 0 },
    { fromCode: 'D', toCode: 'G', cost: 10, order: 1 },
    { fromCode: 'E', toCode: 'F', cost: 2, order: 0 },
    { fromCode: 'F', toCode: 'H', cost: 1, order: 0 },
    { fromCode: 'G', toCode: 'C', cost: 3, order: 0 },
  ];

  for (const edge of edges) {
    await prisma.graphEdge.upsert({
      where: {
        fromCode_toCode: {
          fromCode: edge.fromCode,
          toCode: edge.toCode,
        },
      },
      update: { cost: edge.cost, order: edge.order },
      create: edge,
    });
  }

  // 5. Seed 6 Example Tasks if no tasks exist yet
  const existingTaskCount = await prisma.task.count();
  if (existingTaskCount === 0) {
    let auditTimeMs = Date.now() - 60_000;
    const nextAuditTime = () => {
      auditTimeMs += 1000;
      return new Date(auditTimeMs);
    };

    const emailAgent = agentsByType['EMAIL'];
    const whatsappAgent = agentsByType['WHATSAPP'];
    const meetingAgent = agentsByType['MEETING'];
    const briefingAgent = agentsByType['BRIEFING'];
    const accountingAgent = agentsByType['ACCOUNTING'];

    // Task 1: Normal task completed (A -> B -> C -> F -> H)
    const t1 = await prisma.task.create({
      data: {
        title: 'Send Q2 Client Onboarding Welcome Email',
        description: 'Send welcome packet and onboarding timeline to Acme Logistics.',
        agentId: emailAgent.id,
        createdById: demoUser.id,
        isSensitive: false,
        currentState: 'H',
        draftVersion: 1,
        status: 'COMPLETED',
        draft:
          'Subject: Welcome to Oryntra — Q2 Onboarding\n\nDear Acme Logistics Team,\n\nWe are excited to kick off your Q2 onboarding. Attached is your kickoff checklist and point-of-contact directory.\n\nBest regards,\nOryntra Email Agent',
      },
    });
    await prisma.auditLog.createMany({
      data: [
        {
          taskId: t1.id,
          fromState: null,
          toState: 'A',
          action: 'TASK_RECEIVED',
          note: 'Task created by user',
          actorId: demoUser.id,
          actorType: 'USER',
          actorName: demoUser.name,
          userId: demoUser.id,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t1.id,
          fromState: 'A',
          toState: 'B',
          action: 'ASSIGN_AGENT',
          note: `Assigned to ${emailAgent.name}`,
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Router',
          createdAt: nextAuditTime(),
        },
        {
          taskId: t1.id,
          fromState: 'B',
          toState: 'C',
          action: 'PREPARE_DRAFT',
          note: 'Draft v1 prepared by Email Agent',
          actorId: emailAgent.id,
          actorType: 'AGENT',
          actorName: emailAgent.name,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t1.id,
          fromState: 'C',
          toState: 'F',
          action: 'EXECUTE_ACTION',
          note: 'Non-sensitive task executed automatically',
          actorId: emailAgent.id,
          actorType: 'AGENT',
          actorName: emailAgent.name,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t1.id,
          fromState: 'F',
          toState: 'H',
          action: 'LOG_AUDIT',
          note: 'Execution verified and archived in audit log',
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Audit Engine',
          createdAt: nextAuditTime(),
        },
      ],
    });

    // Task 2: Sensitive Accounting task waiting for approval (D)
    const t2 = await prisma.task.create({
      data: {
        title: 'Approve Cloud Vendor Invoice #INV-2048 ($4,250)',
        description: 'Review monthly cloud infrastructure invoice and schedule ACH payment.',
        agentId: accountingAgent.id,
        createdById: demoUser.id,
        isSensitive: true,
        currentState: 'D',
        draftVersion: 1,
        status: 'WAITING_APPROVAL',
        draft:
          'INVOICE PAYMENT DRAFT (v1)\nVendor: Nimbus Cloud Services\nInvoice: #INV-2048\nAmount: $4,250.00\nCost Center: Engineering Infrastructure\nStatus: Pending Human Approval before release.',
      },
    });
    await prisma.auditLog.createMany({
      data: [
        {
          taskId: t2.id,
          fromState: null,
          toState: 'A',
          action: 'TASK_RECEIVED',
          note: 'Accounting task created (marked sensitive)',
          actorId: demoUser.id,
          actorType: 'USER',
          actorName: demoUser.name,
          userId: demoUser.id,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t2.id,
          fromState: 'A',
          toState: 'B',
          action: 'ASSIGN_AGENT',
          note: `Assigned to ${accountingAgent.name}`,
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Router',
          createdAt: nextAuditTime(),
        },
        {
          taskId: t2.id,
          fromState: 'B',
          toState: 'C',
          action: 'PREPARE_DRAFT',
          note: 'Draft v1 prepared by Accounting Agent',
          actorId: accountingAgent.id,
          actorType: 'AGENT',
          actorName: accountingAgent.name,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t2.id,
          fromState: 'C',
          toState: 'D',
          action: 'REQUEST_APPROVAL',
          note: 'Sensitive financial task paused for human approval',
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Approval Gate',
          createdAt: nextAuditTime(),
        },
      ],
    });

    // Task 3: Sensitive Accounting task rejected once, revised (v2), waiting at D again
    const t3 = await prisma.task.create({
      data: {
        title: 'Authorize Q2 Contractor Payout Batch',
        description: 'Disburse May contractor retainers totaling $11,800 across 4 contractors.',
        agentId: accountingAgent.id,
        createdById: demoUser.id,
        isSensitive: true,
        currentState: 'D',
        draftVersion: 2,
        status: 'WAITING_APPROVAL',
        draft:
          'PAYOUT BATCH DRAFT (v2 — Revised)\nTotal: $11,400.00 (Adjusted after removing duplicate 4h overtime entry)\nContractors: 4 verified\nRevision Note Addressed: Verified timesheet #TS-881 before resubmitting.',
      },
    });
    await prisma.auditLog.createMany({
      data: [
        {
          taskId: t3.id,
          fromState: null,
          toState: 'A',
          action: 'TASK_RECEIVED',
          note: 'Task created by user',
          actorId: demoUser.id,
          actorType: 'USER',
          actorName: demoUser.name,
          userId: demoUser.id,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t3.id,
          fromState: 'A',
          toState: 'B',
          action: 'ASSIGN_AGENT',
          note: `Assigned to ${accountingAgent.name}`,
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Router',
          createdAt: nextAuditTime(),
        },
        {
          taskId: t3.id,
          fromState: 'B',
          toState: 'C',
          action: 'PREPARE_DRAFT',
          note: 'Draft v1 prepared by Accounting Agent',
          actorId: accountingAgent.id,
          actorType: 'AGENT',
          actorName: accountingAgent.name,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t3.id,
          fromState: 'C',
          toState: 'D',
          action: 'REQUEST_APPROVAL',
          note: 'Waiting for human approval (v1)',
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Approval Gate',
          createdAt: nextAuditTime(),
        },
        {
          taskId: t3.id,
          fromState: 'D',
          toState: 'G',
          action: 'REJECT',
          note: 'Duplicate 4h overtime entry on timesheet #TS-881; please recalculate.',
          actorId: demoUser.id,
          actorType: 'USER',
          actorName: demoUser.name,
          userId: demoUser.id,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t3.id,
          fromState: 'G',
          toState: 'C',
          action: 'REVISE_DRAFT',
          note: 'Revised draft to v2 addressing rejection note',
          actorId: accountingAgent.id,
          actorType: 'AGENT',
          actorName: accountingAgent.name,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t3.id,
          fromState: 'C',
          toState: 'D',
          action: 'REQUEST_APPROVAL',
          note: 'Resubmitted draft v2 for human approval',
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Approval Gate',
          createdAt: nextAuditTime(),
        },
      ],
    });

    // Task 4: Briefing task in state C (Draft Prepared)
    const t4 = await prisma.task.create({
      data: {
        title: 'Prepare Weekly Executive Operations Briefing',
        description: 'Summarize weekly revenue velocity, support SLA, and agent throughput.',
        agentId: briefingAgent.id,
        createdById: demoUser.id,
        isSensitive: false,
        currentState: 'C',
        draftVersion: 1,
        status: 'IN_PROGRESS',
        draft:
          'WEEKLY EXECUTIVE BRIEFING (v1)\n1. Support SLA compliance: 98.4%\n2. Active automation tasks: 5 across 5 agents\n3. Key Highlight: Zero unresolved escalation items.',
      },
    });
    await prisma.auditLog.createMany({
      data: [
        {
          taskId: t4.id,
          fromState: null,
          toState: 'A',
          action: 'TASK_RECEIVED',
          note: 'Task created by user',
          actorId: demoUser.id,
          actorType: 'USER',
          actorName: demoUser.name,
          userId: demoUser.id,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t4.id,
          fromState: 'A',
          toState: 'B',
          action: 'ASSIGN_AGENT',
          note: `Assigned to ${briefingAgent.name}`,
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Router',
          createdAt: nextAuditTime(),
        },
        {
          taskId: t4.id,
          fromState: 'B',
          toState: 'C',
          action: 'PREPARE_DRAFT',
          note: 'Draft v1 prepared by Briefing Agent',
          actorId: briefingAgent.id,
          actorType: 'AGENT',
          actorName: briefingAgent.name,
          createdAt: nextAuditTime(),
        },
      ],
    });

    // Task 5: WhatsApp task completed (H) & Meeting task at B
    const t5 = await prisma.task.create({
      data: {
        title: 'Schedule Board Strategy Review & Agenda',
        description: 'Book 60-minute Q3 roadmap review with leadership and circulate agenda.',
        agentId: meetingAgent.id,
        createdById: demoUser.id,
        isSensitive: true,
        currentState: 'B',
        draftVersion: 1,
        status: 'IN_PROGRESS',
        draft: '',
      },
    });
    await prisma.auditLog.createMany({
      data: [
        {
          taskId: t5.id,
          fromState: null,
          toState: 'A',
          action: 'TASK_RECEIVED',
          note: 'Task created by user',
          actorId: demoUser.id,
          actorType: 'USER',
          actorName: demoUser.name,
          userId: demoUser.id,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t5.id,
          fromState: 'A',
          toState: 'B',
          action: 'ASSIGN_AGENT',
          note: `Assigned to ${meetingAgent.name}`,
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Router',
          createdAt: nextAuditTime(),
        },
      ],
    });

    const t6 = await prisma.task.create({
      data: {
        title: 'Send WhatsApp Delivery Confirmation to VIP Client',
        description: 'Notify client that Q2 hardware shipment has cleared customs.',
        agentId: whatsappAgent.id,
        createdById: demoUser.id,
        isSensitive: false,
        currentState: 'H',
        draftVersion: 1,
        status: 'COMPLETED',
        draft:
          'Hi Sarah! Quick update from Oryntra: your Q2 shipment has cleared customs and is scheduled for delivery tomorrow morning between 9–11 AM.',
      },
    });
    await prisma.auditLog.createMany({
      data: [
        {
          taskId: t6.id,
          fromState: null,
          toState: 'A',
          action: 'TASK_RECEIVED',
          note: 'Task created by user',
          actorId: demoUser.id,
          actorType: 'USER',
          actorName: demoUser.name,
          userId: demoUser.id,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t6.id,
          fromState: 'A',
          toState: 'B',
          action: 'ASSIGN_AGENT',
          note: `Assigned to ${whatsappAgent.name}`,
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Router',
          createdAt: nextAuditTime(),
        },
        {
          taskId: t6.id,
          fromState: 'B',
          toState: 'C',
          action: 'PREPARE_DRAFT',
          note: 'Draft v1 prepared by WhatsApp Agent',
          actorId: whatsappAgent.id,
          actorType: 'AGENT',
          actorName: whatsappAgent.name,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t6.id,
          fromState: 'C',
          toState: 'F',
          action: 'EXECUTE_ACTION',
          note: 'WhatsApp notification dispatched',
          actorId: whatsappAgent.id,
          actorType: 'AGENT',
          actorName: whatsappAgent.name,
          createdAt: nextAuditTime(),
        },
        {
          taskId: t6.id,
          fromState: 'F',
          toState: 'H',
          action: 'LOG_AUDIT',
          note: 'Delivery update logged in audit trail',
          actorId: 'SYSTEM',
          actorType: 'SYSTEM',
          actorName: 'Oryntra Audit Engine',
          createdAt: nextAuditTime(),
        },
      ],
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
