# QueueLess – Smart Virtual Queue Management System

Production-style full-stack virtual queue management platform built with **Java 21**, **Spring Boot 3.4**, **Spring Data JPA / Hibernate**, **Spring Security (JWT)**, **Flyway**, **PostgreSQL 17**, **WebSockets**, and **React + TypeScript + Tailwind CSS**.

---

## Architecture Overview

- **Backend (`/backend`)**: Java 21 Maven Spring Boot 3.4 application exposing REST APIs (`/api/**`), Swagger/OpenAPI documentation (`/swagger-ui.html`, `/v3/api-docs`), and raw JSON WebSocket broadcasts (`/ws`) backed by PostgreSQL + Flyway migrations (`V1__init_schema.sql`, `V2__seed_initial_data.sql`).
- **Frontend (`/src`, `/shared`)**: React 19 + TypeScript + Vite SPA communicating with the backend via `/api` and `/ws`.
- **Concurrency & Scheduling**:
  - `QueueEngineServiceImpl` uses Spring `@Transactional` + JPA `PESSIMISTIC_WRITE` row locks on `services` and `counters` paired with PostgreSQL unique sequence constraints and a partial unique index blocking duplicate active tokens per customer/service/day.
  - Anti-starvation scheduler dispatches `EMERGENCY` tokens first, then alternates `PRIORITY` and `NORMAL` tokens bounded by each centre's configurable `priority_ratio`.
  - Weighted rolling ETA dynamically recalculates queue positions and wait times from recent `service_history` durations.

---

## Environment Variables

| Variable | Local Windows Default | Description |
| --- | --- | --- |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5432/queueless` | JDBC connection URL for PostgreSQL 17 |
| `SPRING_DATASOURCE_USERNAME` | `postgres` | PostgreSQL username |
| `SPRING_DATASOURCE_PASSWORD` | *(required — no default)* | PostgreSQL user password |
| `JWT_SECRET` | *(32+ char random string recommended)* | HS256 JWT signing secret |
| `JWT_EXPIRATION_MS` | `43200000` | JWT validity duration in milliseconds (12 hours) |
| `PORT` | `8080` | Spring Boot HTTP & WebSocket port |
| `VITE_BACKEND_URL` | `http://localhost:8080` | Target backend URL used by Vite `/api` and `/ws` dev proxy |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | *(optional)* | Leave blank to claim admin interactively via `/api/auth/bootstrap-admin` |

---

## Running Locally on Windows (Local PostgreSQL 17)

Use this mode when PostgreSQL 17 is already running directly on Windows (`localhost:5432`) with database `queueless`. Do **not** start the Docker Compose `postgres` service at the same time on port `5432`.

### 1. Start the Spring Boot Backend (PowerShell)

```powershell
cd backend
$env:SPRING_DATASOURCE_URL="jdbc:postgresql://localhost:5432/queueless"
$env:SPRING_DATASOURCE_USERNAME="postgres"
$env:SPRING_DATASOURCE_PASSWORD="YOUR_POSTGRES_PASSWORD"
$env:JWT_SECRET="replace-with-a-32-plus-character-random-secret-key"
$env:JWT_EXPIRATION_MS="43200000"
$env:PORT="8080"

mvn clean test
mvn spring-boot:run
```

On startup, Flyway automatically executes `V1__init_schema.sql` (creating the 9 tables) and `V2__seed_initial_data.sql` (seeding roles, centres, services, counters, and operational records), and Hibernate validates the schema (`ddl-auto=validate`).

### 2. Start the React + Vite Frontend (Second PowerShell Window)

```powershell
$env:VITE_BACKEND_URL="http://localhost:8080"
npm install
npm run dev
```

Open `http://localhost:3000`. Vite proxies `/api/*` and `/ws` directly to `http://localhost:8080`.
Swagger UI is available at `http://localhost:8080/swagger-ui.html`.

---

## Running with Docker Compose (Containerized PostgreSQL + Backend)

Use this mode when you do **not** want to connect to your local Windows PostgreSQL service (stop local PostgreSQL on `5432` first, or pass `DOCKER_POSTGRES_PORT=5433`):

```powershell
cd backend
$env:POSTGRES_USER="postgres"
$env:POSTGRES_PASSWORD="YOUR_DOCKER_POSTGRES_PASSWORD"
$env:JWT_SECRET="replace-with-a-32-plus-character-random-secret-key"
docker compose up --build
```

---

## Local Development vs. Google AI Studio / Cloud Deployment

- **Local Development**: Your browser loads Vite at `http://localhost:3000` on your Windows PC, and Vite's dev proxy forwards `/api` and `/ws` to `http://localhost:8080` on the same machine.
- **Google AI Studio Remote Preview / Cloud Deployment**: The Google AI Studio preview runs inside a remote Linux Cloud Run container that has Node/Vite only (no JDK, Maven, Docker, or access to your Windows `localhost:5432` / `localhost:8080`). For a hosted frontend to reach Spring Boot, deploy the `backend/` service (e.g., Cloud Run + Cloud SQL / managed PostgreSQL) and set `VITE_BACKEND_URL` (or your reverse proxy / load balancer routes for `/api` and `/ws`) to that deployed HTTPS backend URL.
