# Oryntra — Personal AI Employee

Oryntra is a full-stack Personal AI Employee platform and Artificial Intelligence Lab state-space search application. Users submit business tasks, Oryntra assigns them to specialized AI agents, prepares drafts, enforces human approval gates for sensitive/accounting workflows, executes approved actions, and records every transition in a persistent audit log.

## Tech Stack

- **Frontend (`client/`)**: React, Vite, TypeScript, Tailwind CSS, React Router, Axios, React Flow (`@xyflow/react`), Lucide Icons
- **Backend (`server/`)**: Node.js, Express, TypeScript, Prisma ORM, JWT Authentication (`jsonwebtoken`), `bcryptjs`, `zod`
- **Database**: SQLite (`prisma/dev.db`) via Prisma ORM (portable to PostgreSQL by updating the Prisma `datasource` provider and `DATABASE_URL`)

## Prerequisites

- **Node.js** v18+ (tested on Node v24.20.0) and **npm**

## Project Structure

```text
oryntra/
|- client/                  # React + Vite + TypeScript frontend
|  |- public/               # Static assets (favicon.svg)
|  |- src/
|  |  |- components/        # Layout, OryntraLogo, ProtectedRoute, StateBadge, TaskStateTracker, StateGraphNode
|  |  |- context/           # AuthContext, ToastContext
|  |  |- lib/               # Axios API client, state metadata
|  |  |- pages/             # Login, Dashboard, Tasks, Agents, Graph Representation, Audit Log
|  |  |- types/             # Shared frontend TypeScript types
|  |- .env.example
|  |- package.json
|- server/                  # Express + TypeScript + Prisma backend
|  |- prisma/
|  |  |- schema.prisma      # User, Agent, Task, AuditLog, GraphNode, GraphEdge
|  |  |- seed.ts            # Demo user, 5 agents, 8 nodes (A-H), 9 edges, sample tasks
|  |  |- migrations/        # Prisma SQL migrations
|  |- src/
|  |  |- lib/prisma.ts      # Prisma client instance
|  |  |- middleware/auth.ts # JWT auth middleware
|  |  |- routes/            # auth, dashboard, agents, tasks, audit, graph, search
|  |  |- services/          # workflow state machine & BFS / DFS / UCS / A* / Heuristic search
|  |  |- index.ts           # Express server entry point
|  |- .env.example
|  |- package.json
|- .gitignore
|- package.json             # Root scripts to run client + server together
|- README.md
```

## Setup & Installation

### 1. Install Dependencies

Install packages in the root, `client/`, and `server/` directories:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

*(Or run `npm run install:all` from the `oryntra/` root directory.)*

### 2. Environment Variables

Copy `server/.env.example` to `server/.env` (if not already present):

```env
PORT=5000
DATABASE_URL="file:./dev.db"
JWT_SECRET="replace-with-a-secure-random-secret"
CLIENT_ORIGIN="http://localhost:5173"
```

Optionally copy `client/.env.example` to `client/.env` (`VITE_API_URL=http://localhost:5000/api`).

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
- **Backend API**: http://localhost:5000 (Health check: `GET http://localhost:5000/api/health`)

## Demo Login Credentials

- **Email**: `demo@oryntra.ai`
- **Password**: `oryntra123`

## AI State-Space Search Model (A–H)

- **States**: `A` (Task Received) → `B` (Agent Assigned) → `C` (Draft Prepared) → `D` (Waiting for Human Approval) → `E` (Approved) → `F` (Action Executed) → `G` (Rejected / Needs Revision) → `H` (Audit Logged)
- **Routes**:
  - `P1`: `A → B → C → F → H` (`9 min` — shortest normal path)
  - `P2`: `A → B → C → D → E → F → H` (`20 min` — sensitive, approved first time)
  - `P3`: `A → B → C → D → G → C → F → H` (`23 min` — rejected once, revised, executed)
  - `P4`: `A → B → C → D → G → C → D → E → F → H` (`34 min` — rejected once, revised, approved on second request)
- **Search Algorithms** (executed on backend `POST /api/search`):
  - **BFS**: `A B C D F E G H` | Path `A → B → C → F → H` | Cost `9 min` | `8` expanded | Optimal: `Yes`
  - **DFS**: `A B C D E F H` | Path `A → B → C → D → E → F → H` | Cost `20 min` | `7` expanded | Optimal: `No`
  - **Uniform Cost (UCS)**: `A B C D F H` | Path `A → B → C → F → H` | Cost `9 min` | `6` expanded | Optimal: `Yes`
  - **A\***: `A B C F H` | Path `A → B → C → F → H` | Cost `9 min` | `5` expanded | Optimal: `Yes`
  - **Heuristic Search (Greedy Best-First)**: `A B C F H` | Path `A → B → C → F → H` | Cost `9 min` | `5` expanded | Optimal: `Yes`
