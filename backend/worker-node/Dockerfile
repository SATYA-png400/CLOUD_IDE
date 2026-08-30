FROM node:18-alpine

# Install Docker CLI so the worker can spawn sandboxes
RUN apk add --no-cache docker-cli

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY database/package*.json ./database/
COPY backend/worker-node/package*.json ./backend/worker-node/

# Install dependencies
RUN npm install

# Copy source code
COPY database/ ./database/
COPY backend/worker-node/ ./backend/worker-node/

# Generate Prisma Client
WORKDIR /app/database
RUN npx prisma generate

# Start Worker Node
WORKDIR /app/backend/worker-node
CMD ["node", "worker.js"]
