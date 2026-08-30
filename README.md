# ☁️ Distributed Cloud IDE & Execution Sandbox

A full-stack, distributed online code editor and remote code execution engine built with a microservices architecture. This platform allows users to write, execute, and test code (C++, Python) in secure Docker sandboxes, featuring real-time terminal output and AI-powered test case generation.

## 🎥 Live Demo
*(Upload your screen recording or GIF here!)*
![Demo Placeholder](https://via.placeholder.com/800x400.png?text=Add+Your+Demo+GIF+Here)

## 🚀 The Problem It Solves

Standard online compilers often run code synchronously on the main server, making them vulnerable to malicious system calls, infinite loops, and heavy CPU load. 

This project solves those problems by implementing a **distributed microservice architecture**:
1. **Security:** User code is executed inside ephemeral, network-isolated Docker containers.
2. **Scalability:** Heavy compilation tasks are offloaded to asynchronous Worker Nodes using Message Queues (BullMQ), ensuring the API Gateway never blocks.
3. **Real-time Feedback:** Standard output/error is streamed back to the client in real-time using Redis Pub/Sub and WebSockets (Socket.io).

## ✨ Key Features

* **Multi-Language Support:** Compiles and runs C++ and Python 3.
* **Isolated Execution:** Code runs in disposable Docker sandboxes with strict memory and time limits.
* **Interactive Terminal:** Streams `stdout` and `stderr` to the UI in real-time.
* **AI Edge Case Generator:** Integrates with **Google Gemini (GenAI)** to analyze user code and automatically generate tricky, complex edge cases for testing.
* **Scalable Queueing:** Uses BullMQ and Redis to handle concurrent execution requests securely without crashing the server.

## 🛠️ Tech Stack & Architecture

Here is how the technologies work together:

* **Frontend:** `Next.js` (React), `Tailwind CSS`, and `Monaco Editor` (the core engine behind VS Code) for a professional IDE experience.
* **API Gateway:** `Node.js` & `Express.js`. Handles HTTP requests, saves data, and pushes jobs to the queue.
* **Message Queue:** `BullMQ` & `Redis`. Decouples the API from the heavy lifting of code execution.
* **Worker Node:** A separate `Node.js` service that constantly pulls jobs from Redis and spawns secure child processes.
* **Sandboxing:** `Docker`. The worker creates a temporary Alpine Linux container with no network access (`--network none`) to securely compile and run the user's code.
* **Real-Time Communcation:** `Socket.io` & `Redis Pub/Sub`. The worker streams terminal logs to Redis, which the API Gateway catches and emits to the Frontend via WebSockets.
* **Database:** `PostgreSQL` & `Prisma ORM` for securely storing user submissions and problem sets.
* **AI Integration:** `@google/genai` (Gemini 3.6 Flash) for the smart test-case generation feature.

## 📂 Project Structure

```text
CLOUD_IDE/
├── frontend/             # Next.js UI, Monaco Editor, Tailwind CSS
├── backend/
│   ├── api-gateway/      # Express Server, Socket.io, Queue Producer
│   └── worker-node/      # BullMQ Consumer, Docker Execution, Pub/Sub
├── database/             # Prisma Schema, PostgreSQL migrations
└── docker/               # Sandbox Dockerfiles
```

## ⚙️ How to Run Locally

### Prerequisites
* Node.js (v18+)
* Docker Desktop (running)
* PostgreSQL and Redis (Can be run via Docker)

### Setup
1. Clone the repository.
2. Add your `DATABASE_URL` and `GEMINI_API_KEY` to the `.env` file at the root.
3. Run `npm install` in the root (if using a monorepo setup) or inside each directory.

### Start the Microservices
You must run these three services concurrently in separate terminals:

**1. API Gateway:**
```bash
cd backend/api-gateway
npm run dev
```

**2. Worker Node:**
```bash
cd backend/worker-node
npm start
```

**3. Frontend:**
```bash
cd frontend
npm run dev
```

Navigate to `http://localhost:3000` to start writing code!
