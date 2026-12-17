# QueueLess – Smart Virtual Queue Management System

**QueueLess** is a production-style full-stack smart virtual queue management platform that enables customers to join service queues digitally, track their token status and avoid physical waiting lines. It provides staff with efficient counter management tools and administrators with centralized control over service centres, services, counters, users and queue operations.

Built using **Java 21, Spring Boot 3.4, PostgreSQL 17, React 19 and TypeScript**, QueueLess combines secure authentication, real-time communication, concurrency-safe queue processing and intelligent waiting-time estimation.

---

## 🌐 Live Application

| Component | Link |
|---|---|
| Live Frontend | [QueueLess Application](https://queue-less-smart-virtual-queue.vercel.app/) |
| Backend API | [Spring Boot Backend](https://queueless-backend-as3h.onrender.com/) |
| Swagger Documentation | [API Documentation](https://queueless-backend-as3h.onrender.com/swagger-ui/index.html) |
| GitHub Repository | [QueueLess-Smart-Virtual-Queue](https://github.com/sirisha747478/QueueLess-Smart-Virtual-Queue) |

### Deployment Stack

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Neon PostgreSQL |

> **Note:** The backend runs on Render Free hosting. It may take some time to respond to the first request after a period of inactivity.

---

## ✨ Key Features

### 👤 Customer Module
- Secure customer registration and login.
- Browse available service centres and services.
- Join virtual queues and receive digital tokens.
- Track queue position and estimated waiting time.
- View current token status.
- Cancel active queue tokens.
- Access token history and notifications.
- Receive real-time queue updates.

### 🧑‍💼 Staff Module
- Secure staff authentication.
- Access assigned service counters.
- View customers waiting in the queue.
- Call the next eligible customer.
- Serve customers and update token status.
- Skip and recall queue tokens.
- Manage counter operations efficiently.

### 🛡️ Administrator Module
- Manage service centres and services.
- Create and manage service counters.
- Manage staff accounts and assignments.
- Monitor queues across service centres.
- View queue reports and analytics.
- Monitor system activity.
- Access system architecture and database documentation.

---

## 🏗️ Architecture Overview

QueueLess follows a full-stack client-server architecture with a React frontend, Spring Boot backend and PostgreSQL database.

### Frontend (`/src`, `/shared`)
- React 19 + TypeScript + Vite.
- Tailwind CSS for styling.
- Communicates with the backend through REST APIs.
- WebSocket integration for real-time queue updates.

### Backend (`/backend`)
- Java 21 Maven Spring Boot 3.4 application.
- REST APIs exposed through `/api/**`.
- Swagger/OpenAPI documentation.
- Raw JSON WebSocket broadcasts through `/ws`.
- PostgreSQL database integration using Spring Data JPA and Hibernate.
- Flyway database migrations.

### System Architecture

```text
               CUSTOMER / STAFF / ADMIN
                         |
                         v
                React 19 + TypeScript
                      (Vercel)
                         |
                  REST API / WebSocket
                         |
                         v
                  Java 21 + Spring Boot
                       (Render)
                         |
            +------------+------------+
            |            |            |
            v            v            v
       Spring Data   Spring       WebSocket
          JPA        Security     Communication
            |           |
            +-----------+
                         |
                         v
                  PostgreSQL 17
                       (Neon)
```

---

## 🧠 Advanced Queue Management

QueueLess implements concurrency-aware queue processing and intelligent scheduling mechanisms.

### 1. Concurrency Control
- `QueueEngineServiceImpl` uses Spring `@Transactional` transactions.
- JPA `PESSIMISTIC_WRITE` row-level locks on `services` and `counters`.
- PostgreSQL unique sequence constraints ensure reliable token generation.
- A partial unique index prevents duplicate active tokens for the same customer, service and day.

### 2. Anti-Starvation Scheduling
The queue scheduler prioritizes emergency requests while balancing priority and normal customers.

- `EMERGENCY` tokens are dispatched first.
- `PRIORITY` and `NORMAL` customers are scheduled using an alternating strategy.
- Each service centre supports a configurable `priority_ratio`.
- The mechanism helps prevent normal customers from experiencing indefinite delays.

### 3. Intelligent Estimated Waiting Time (ETA)
- Uses recent `service_history` durations.
- Applies weighted rolling calculations to estimate service duration.
- Dynamically recalculates queue positions and expected waiting times.
- Considers current queue progression and ongoing service activity.

### 4. Token Management
- Daily token sequencing.
- Duplicate active token prevention.
- Transaction-safe queue operations.
- Centralized token lifecycle management.

---

## 🔄 Queue Management Workflow

1. Customer selects a service centre.
2. Customer chooses an available service.
3. Customer joins the virtual queue.
4. System generates a digital token.
5. Staff calls the next eligible customer.
6. Token status changes to `CALLED`.
7. Staff starts and completes service.
8. Token status changes to `SERVED`.

### Token Lifecycle

```text
WAITING
   |
   v
CALLED
   |
   v
SERVING
   |
   v
SERVED
```

Additional token statuses:

- `SKIPPED`
- `CANCELLED`

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Programming Language | Java 21 |
| Backend Framework | Spring Boot 3.4 |
| Frontend Framework | React 19 |
| Frontend Language | TypeScript |
| Build Tool | Maven |
| Frontend Build Tool | Vite |
| Styling | Tailwind CSS |
| ORM | Spring Data JPA / Hibernate |
| Database | PostgreSQL 17 |
| Database Migration | Flyway |
| Authentication | Spring Security + JWT |
| Real-time Communication | WebSockets |
| API Documentation | Swagger / OpenAPI |
| Testing | JUnit 5, Mockito |
| Containerization | Docker / Docker Compose |
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Database Hosting | Neon PostgreSQL |

---

## 📂 Project Structure

```text
QueueLess-Smart-Virtual-Queue/
│
├── backend/
│   ├── src/
│   │   ├── main/
│   │   │   ├── java/com/queueless/
│   │   │   └── resources/
│   │   │       └── db/migration/
│   │   │
│   │   └── test/
│   │
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── pom.xml
│
├── src/
│   ├── components/
│   ├── lib/
│   ├── assets/
│   └── App.tsx
│
├── shared/
├── public/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

---

## ⚙️ Environment Variables

Configure the following environment variables for the backend and frontend.

### Backend Configuration

| Variable | Local Default | Description |
|---|---|---|
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5432/queueless` | PostgreSQL JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | `postgres` | PostgreSQL username |
| `SPRING_DATASOURCE_PASSWORD` | Required | PostgreSQL password |
| `JWT_SECRET` | Required for production | HS256 JWT signing secret |
| `JWT_EXPIRATION_MS` | `43200000` | JWT validity duration (12 hours) |
| `PORT` | `8080` | Spring Boot HTTP and WebSocket port |
| `ADMIN_EMAIL` | Optional | Initial administrator email |
| `ADMIN_PASSWORD` | Optional | Initial administrator password |

If `ADMIN_EMAIL` and `ADMIN_PASSWORD` are not configured, the initial administrator can be claimed through `/api/auth/bootstrap-admin`, subject to the application's one-time bootstrap rules.

### Frontend Configuration

| Variable | Local Default | Description |
|---|---|---|
| `VITE_BACKEND_URL` | `http://localhost:8081` | Backend base URL used by the frontend |

**Security:** Never commit actual database passwords, JWT secrets, access tokens or production credentials to GitHub.

---

## 💻 Running Locally on Windows

This setup assumes PostgreSQL 17 is already installed and running directly on Windows.

### Prerequisites

- Java 21
- Maven 3.9+
- Node.js and npm
- PostgreSQL 17
- Git

### 1. Clone the Repository

```powershell
git clone https://github.com/sirisha747478/QueueLess-Smart-Virtual-Queue.git

cd QueueLess-Smart-Virtual-Queue
```

### 2. Create the PostgreSQL Database

Open PostgreSQL and execute:

```sql
CREATE DATABASE queueless;
```

### 3. Start the Spring Boot Backend

Open PowerShell:

```powershell
cd backend

$env:SPRING_DATASOURCE_URL="jdbc:postgresql://localhost:5432/queueless"
$env:SPRING_DATASOURCE_USERNAME="postgres"
$env:SPRING_DATASOURCE_PASSWORD="YOUR_POSTGRES_PASSWORD"

$env:JWT_SECRET="replace-with-a-long-random-secret-key"
$env:JWT_EXPIRATION_MS="43200000"

$env:PORT="8081"

mvn clean test

mvn spring-boot:run
```

On startup, Flyway automatically executes the database migrations:

- `V1__init_schema.sql` – Creates the database schema and required tables.
- `V2__seed_initial_data.sql` – Seeds roles, service centres, services, counters and initial operational records.

Hibernate validates the database schema using `ddl-auto=validate`.

### 4. Start the React Frontend

Open a second PowerShell window in the project root:

```powershell
$env:VITE_BACKEND_URL="http://localhost:8081"

npm install

npm run dev
```

Open the application:

**Frontend:** http://localhost:3000

**Backend:** http://localhost:8081

**Swagger UI:** http://localhost:8081/swagger-ui/index.html

**OpenAPI JSON:** http://localhost:8081/v3/api-docs

### 5. Build the Frontend

```powershell
npm run build
```

### 6. Run Backend Tests

```powershell
cd backend

mvn clean test
```

---

## 🐳 Running with Docker Compose

QueueLess also supports containerized PostgreSQL and backend execution through Docker Compose.

Use this setup when you do not want to connect to your local Windows PostgreSQL instance.

If local PostgreSQL is already using port `5432`, stop it first or configure a different Docker PostgreSQL host port.

From the backend directory:

```powershell
cd backend

$env:POSTGRES_USER="postgres"
$env:POSTGRES_PASSWORD="YOUR_DOCKER_POSTGRES_PASSWORD"
$env:JWT_SECRET="replace-with-a-long-random-secret-key"

docker compose up --build
```

Docker Compose starts the configured services using the environment variables.

---

## ☁️ Local Development vs. Cloud Deployment

### Local Development
- Browser loads the React application through Vite at `http://localhost:3000`.
- Vite communicates with the backend running at `http://localhost:8081`.
- Backend connects to PostgreSQL running on Windows at `localhost:5432`.
- REST APIs and WebSocket connections are routed to the local Spring Boot backend.

### Google AI Studio Remote Preview
The Google AI Studio preview environment runs remotely and does not have direct access to the PostgreSQL database or backend running on your Windows machine.

For cloud-based access, the Spring Boot backend must be deployed separately and the frontend must use the deployed backend URL through `VITE_BACKEND_URL`.

### Production Deployment
QueueLess uses:

- **Vercel** for hosting the React frontend.
- **Render** for hosting the Spring Boot backend.
- **Neon** for managed PostgreSQL database hosting.

The deployed frontend communicates with the backend using HTTPS REST APIs and secure WebSocket connections.

---

## 🔐 Security

- JWT-based authentication.
- Role-based access control for `CUSTOMER`, `STAFF` and `ADMIN`.
- Protected REST API endpoints.
- Spring Security authentication and authorization.
- Configurable CORS restrictions.
- WebSocket origin restrictions.
- Environment-based configuration for sensitive credentials.
- Database access through Spring Data JPA.

---

## 📖 API Documentation

QueueLess exposes REST APIs for the following modules:

- Authentication and user registration.
- Customer queue management.
- Staff counter operations.
- Administration and user management.
- Service centres and service management.
- Queue board and status.
- Notifications and queue history.
- Reports and analytics.

Interactive API documentation is available through Swagger UI:

[Open QueueLess Swagger Documentation](https://queueless-backend-as3h.onrender.com/swagger-ui/index.html)

OpenAPI JSON:

[View API Specification](https://queueless-backend-as3h.onrender.com/v3/api-docs)

---

## 🚀 Future Enhancements

- SMS-based queue notifications.
- QR-code-based token verification.
- Advanced queue analytics and forecasting.
- Mobile application support.
- Multi-language support.
- Additional service centre integrations.

---

## 👩‍💻 Author

**Sirisha Majjari**

- GitHub: [sirisha747478](https://github.com/sirisha747478)
- LinkedIn: [Majjari Sirisha](https://www.linkedin.com/in/majjari-sirisha/)

---

## ⭐ Support

If you find this project useful, consider giving the repository a star!

**QueueLess – Skip the Line, Save Your Time.**
