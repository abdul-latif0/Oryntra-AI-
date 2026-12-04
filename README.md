# Oryntra — Personal AI Employee & State-Space Search Platform

**Oryntra** is a full-stack Personal AI Employee console and Artificial Intelligence Lab state-space search application. Users submit operational business tasks, Oryntra routes them to specialized AI agents, prepares structured drafts, enforces **human-in-the-loop approval gates** for sensitive or financial workflows, executes approved actions, and persists every state transition in an immutable audit trail.

Alongside live task automation, Oryntra models its entire task lifecycle (`A → H`) as an **8-state weighted directed graph** and provides an interactive **Graph Representation & Search Visualizer** powered by backend implementations of **BFS**, **DFS**, **Uniform Cost Search (UCS)**, **A\***, and **Heuristic Search (Greedy Best-First)**.

---

## Table of Contents

- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Specialized AI Agents](#specialized-ai-agents)
- [AI State-Space Search Model (A–H)](#ai-state-space-search-model-ah)
- [Database Schema](#database-schema)
- [API Endpoints Reference](#api-endpoints-reference)
- [Setup & Installation](#setup--installation)
- [Demo Login Credentials](#demo-login-credentials)
- [Production Build & Deployment](#production-build--deployment)
- [Team & Contributors](#team--contributors)

---

## Key Features

- **Specialized AI Workforce**: Five dedicated agents (`Email`, `WhatsApp`, `Meeting`, `Briefing`, and `Accounting`) that generate structured drafts tailored to each task.
- **Human-in-the-Loop Approval Gate (State `D`)**: Sensitive tasks pause automatically at state `D` until reviewed. Approving transitions `D → E → F → H`; rejecting transitions `D → G → C`, increments the draft version, incorporates reviewer feedback, and re-submits for approval.
- **Accounting Safety Policy**: Tasks assigned to the `Accounting Agent` (`isSensitiveDefault = true`) are automatically locked as sensitive and always require human sign-off.
- **Step-by-Step & Auto-Run Execution**: Advance tasks one transition at a time (`step` mode) or automatically until they pause at `D` or finish at goal state `H` (`auto` mode).
- **Persistent Audit Trail**: Every task creation, agent assignment, draft revision, approval, rejection, and execution is recorded chronologically in SQLite via Prisma.
- **Interactive State-Space Graph (`@xyflow/react`)**: Inspect all 8 nodes (`A–H`), 9 weighted directed edges, heuristics `h(n)`, and highlight workflow routes `P1–P4`.
- **Backend Search Visualizer & Live Comparison**: Execute `BFS`, `DFS`, `UCS`, `A*`, and `Heuristic Search` on the backend (`POST /api/search`), animate frontier/visited/path states step-by-step, inspect priority evaluation tables (`g(n)`, `h(n)`, `f(n)`), and compare algorithm metrics side by side.
- **JWT Authentication & Protected Routes**: Secure sign-in with `bcryptjs` password hashing, JWT bearer tokens, and route guards.

---

## Tech Stack

- **Frontend (`client/`)**: React 19, TypeScript, Vite 6, Tailwind CSS 4, React Router 7, Axios, React Flow (`@xyflow/react`), Lucide Icons
- **Backend (`server/`)**: Node.js, Express 4, TypeScript, Prisma ORM 6, JWT (`jsonwebtoken`), `bcryptjs`, `zod`, `cors`, `dotenv`
- **Database**: SQLite (`server/prisma/dev.db`) via Prisma ORM *(portable to PostgreSQL by updating the `datasource` provider in `schema.prisma` and `DATABASE_URL`)*

---

## Project Structure

```text
oryntra/
|- client/                  # React + Vite + TypeScript frontend
|  |- public/               # Static assets (favicon.svg)
|  |- src/
|  |  |- components/        # Layout, OryntraLogo, ProtectedRoute, StateBadge, TaskStateTracker, StateGraphNode
|  |  |- context/           # AuthContext, ToastContext
|  |  |- lib/               # Axios API client, state metadata & date formatters
|  |  |- pages/             # Login, Dashboard, Tasks, Agents, Graph Representation, Audit Log
|  |  |- types/             # Shared frontend TypeScript types
|  |- .env.example
|  |- index.html
|  |- package.json
|  |- vite.config.ts
|- server/                  # Express + TypeScript + Prisma backend
|  |- prisma/
|  |  |- schema.prisma      # User, Agent, Task, AuditLog, GraphNode, GraphEdge
|  |  |- seed.ts            # Demo user, 5 agents, 8 nodes (A-H), 9 edges, 6 sample tasks
|  |  |- migrations/        # Prisma SQL migrations
|  |- src/
|  |  |- lib/prisma.ts      # Prisma client singleton
|  |  |- middleware/auth.ts # JWT signing & verification middleware
|  |  |- routes/            # auth, dashboard, agents, tasks, audit, graph, search
|  |  |- services/          # workflow state machine & BFS / DFS / UCS / A* / Heuristic search
|  |  |- index.ts           # Express server entry point & CORS configuration
|  |- .env.example
|  |- package.json
|  |- tsconfig.json
|- .gitignore               # Root ignore rules (node_modules, dist, .env, *.db)
|- package.json             # Root scripts to install, build, and run client + server together
|- README.md
```

---

## Specialized AI Agents

| Agent Name | Type | Default Sensitivity | Primary Responsibility |
| :--- | :--- | :--- | :--- |
| **Email Agent** | `EMAIL` | Configurable | Drafts and sends professional business emails, client replies, and follow-ups |
| **WhatsApp Agent** | `WHATSAPP` | Configurable | Drafts and sends concise WhatsApp updates, reminders, and client notifications |
| **Meeting Agent** | `MEETING` | Configurable | Schedules meetings, coordinates attendees, and prepares structured agendas |
| **Briefing Agent** | `BRIEFING` | Configurable | Prepares executive business briefings, daily summaries, and KPI digests |
| **Accounting Agent** | `ACCOUNTING` | **Always Sensitive** | Prepares invoices, vendor payouts, and reconciliations (locked to require human approval) |

---

## AI State-Space Search Model (A–H)

### State Space & Heuristics

| Code | State Label | Heuristic `h(n)` | Role |
| :---: | :--- | :---: | :--- |
| **A** | Task Received | `9` | Initial State |
| **B** | Agent Assigned | `8` | Intermediate |
| **C** | Draft Prepared | `3` | Intermediate / Revision Target |
| **D** | Waiting for Human Approval | `13` | Approval Gate |
| **E** | Approved | `3` | Intermediate |
| **F** | Action Executed | `1` | Intermediate |
| **G** | Rejected / Needs Revision | `6` | Feedback Loop |
| **H** | Audit Logged | `0` | **Goal State** |

### Weighted Transitions (9 Directed Edges)

- `A → B` (`1 min`) • `B → C` (`5 min`) • `C → D` (`1 min`) • `C → F` (`2 min`)
- `D → E` (`10 min`) • `D → G` (`10 min`) • `E → F` (`2 min`) • `F → H` (`1 min`) • `G → C` (`3 min`)

### Workflow Routes (`P1–P4`)

- **`P1`**: `A → B → C → F → H` — **`9 min`** *(shortest normal path, no approval needed)*
- **`P2`**: `A → B → C → D → E → F → H` — **`20 min`** *(sensitive task, approved on first review)*
- **`P3`**: `A → B → C → D → G → C → F → H` — **`23 min`** *(rejected once, revised, then executed)*
- **`P4`**: `A → B → C → D → G → C → D → E → F → H` — **`34 min`** *(rejected once, revised, approved on second review)*

### Search Algorithms (`POST /api/search`)

| Algorithm | Expansion Order | Path Found | Total Cost | Nodes Expanded | Optimal? | Working Principle |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **BFS** | `A B C D F E G H` | `A → B → C → F → H` | `9 min` | `8` | Yes | Explores level by level using a FIFO queue |
| **DFS** | `A B C D E F H` | `A → B → C → D → E → F → H` | `20 min` | `7` | No | Explores as deep as possible first using a LIFO stack |
| **Uniform Cost (UCS)** | `A B C D F H` | `A → B → C → F → H` | `9 min` | `6` | Yes | Expands lowest cumulative path cost `g(n)` first using a priority queue |
| **A\*** | `A B C F H` | `A → B → C → F → H` | `9 min` | `5` | Yes | Expands lowest `f(n) = g(n) + h(n)` first using a priority queue |
| **Heuristic Search** | `A B C F H` | `A → B → C → F → H` | `9 min` | `5` | Yes | Expands lowest heuristic `h(n)` first using a priority queue (Greedy Best-First) |

---

## Database Schema

Defined in `server/prisma/schema.prisma`:

- **`User`**: Application accounts (`id`, `name`, `email`, `passwordHash`, `role`, `createdAt`)
- **`Agent`**: Registered AI employees (`id`, `name`, `type`, `description`, `isSensitiveDefault`, `status`)
- **`Task`**: Business tasks (`id`, `title`, `description`, `agentId`, `createdById`, `isSensitive`, `currentState`, `draft`, `draftVersion`, `status`)
- **`AuditLog`**: Immutable state-transition records (`id`, `taskId`, `fromState`, `toState`, `action`, `note`, `actorId`, `actorType`, `actorName`, `createdAt`)
- **`GraphNode` & `GraphEdge`**: Persisted state-space graph nodes (`code`, `label`, `heuristic`, `isInitial`, `isGoal`) and weighted directed edges (`fromCode`, `toCode`, `cost`, `order`)

---

## API Endpoints Reference

All routes except `/api/health` and `/api/auth/login` require an `Authorization: Bearer <token>` header.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check (`status`, `service`, `timestamp`) |
| `POST` | `/api/auth/login` | Authenticate user and return JWT + profile |
| `GET` | `/api/auth/me` | Return current authenticated user |
| `GET` | `/api/dashboard` | Summary stats, agent workloads, recent tasks, and recent audit logs |
| `GET` | `/api/agents` | List all 5 AI agents with live task counts |
| `GET` | `/api/agents/:id` | Single agent details with assigned tasks |
| `GET` | `/api/tasks` | List tasks (filterable by `state`, `agentId`, `sensitive`) |
| `POST` | `/api/tasks` | Create a task and optionally auto-advance (`A → B → C → D/H`) |
| `GET` | `/api/tasks/:id` | Get full task detail, current draft, and audit history |
| `POST` | `/api/tasks/:id/advance` | Advance task by 1 step (`mode: "step"`) or auto-run (`mode: "auto"`) |
| `POST` | `/api/tasks/:id/approve` | Approve task at state `D` (`D → E → F → H`) |
| `POST` | `/api/tasks/:id/reject` | Reject task at state `D` with revision note (`D → G → C → ...`) |
| `GET` | `/api/tasks/:id/audit` | Audit log entries for a specific task |
| `GET` | `/api/audit` | Global audit log (optional `taskId` filter) |
| `GET` | `/api/graph` | Fetch persisted state-space nodes and weighted edges |
| `POST` | `/api/search` | Execute `BFS`, `DFS`, `UCS`, `ASTAR`, or `HEURISTIC` and return step trace |

---

## Setup & Installation

### Prerequisites

- **Node.js** v18+ (tested on Node v24.20.0) and **npm**

### 1. Install Dependencies

```bash
npm run install:all
```

*(Equivalent to running `npm install` in the root, `server/`, and `client/` directories.)*

### 2. Environment Variables

Copy `server/.env.example` to `server/.env`:

```env
PORT=5000
DATABASE_URL="file:./dev.db"
JWT_SECRET="replace-with-a-secure-random-secret"
CLIENT_ORIGIN="http://localhost:5173"
```

Optionally copy `client/.env.example` to `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Database Migration & Seed

Run Prisma migrations and seed the SQLite database from inside `server/`:

```bash
cd server
npx prisma migrate dev
npx prisma db seed
```

### 4. Run Frontend & Backend Together

From the `oryntra/` root directory:

```bash
npm run dev
```

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:5000 (`GET http://localhost:5000/api/health`)

---

## Demo Login Credentials

- **Email**: `demo@oryntra.ai`
- **Password**: `oryntra123`

---

## Production Build & Deployment

Run a full production build for both server and client from the root directory:

```bash
npm run build
```

- **Frontend (`client/dist/`)**: Deployable to static hosts such as **Vercel** or **Netlify** with `VITE_API_URL` pointing to your backend `/api` URL.
- **Backend (`server/dist/`)**: Run `npx prisma generate && npm run build` and start with `npm start` (`node dist/index.js`) on **Render**, **Railway**, or a Node VPS with `PORT`, `DATABASE_URL`, `JWT_SECRET`, and `CLIENT_ORIGIN` configured. *(For persistent cloud storage on platforms with ephemeral disks, switch Prisma's datasource provider to `postgresql`.)*

---

## Team & Contributors

| Name | Student ID | Role & Project Participation |
| :--- | :--- | :--- |
| **Abdul Latif** | `CSC-25F-029` | Project Lead & Full-Stack Architecture — Designed the Express + TypeScript backend, JWT authentication, workflow state machine (`A–H` transitions, approval/rejection gates), CORS/API integration, and repository deployment setup. |
| **Mudasir Ahmed** | `CSC-26F-026` | AI Search & Graph Modeling — Implemented and verified the state-space search engine (`BFS`, `DFS`, `Uniform Cost Search`, `A*`, and `Heuristic Search`), heuristic formulation `h(n)`, weighted edge costs, and optimal-path evaluation. |
| **Abdul Kabeer** | `CSC-25F-027` | Frontend UI/UX & Visualization — Built the React + Tailwind CSS interface, fixed-scroll navigation layout, custom Oryntra SVG branding, interactive `@xyflow/react` state-space graph, and step-by-step algorithm animation controls. |
| **Sohaib Hingoro** | `CSC-25F-021` | Database, Audit Logging & QA — Designed the Prisma schema (`User`, `Agent`, `Task`, `AuditLog`, `GraphNode`, `GraphEdge`), seeded sample tasks and agent policies, validated the audit trail ordering, and performed end-to-end API/UI testing. |
