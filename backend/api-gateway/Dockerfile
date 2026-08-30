FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY database/package*.json ./database/
COPY backend/api-gateway/package*.json ./backend/api-gateway/

# Install dependencies
RUN npm install

# Copy source code
COPY database/ ./database/
COPY backend/api-gateway/ ./backend/api-gateway/

# Generate Prisma Client
WORKDIR /app/database
RUN npx prisma generate

# Start API Gateway
WORKDIR /app/backend/api-gateway
CMD ["node", "server.js"]
