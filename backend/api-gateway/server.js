import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import cors from 'cors';
import { prisma } from '@cloud-ide/db';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());

// Redis connection setup
const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
const REDIS_PORT = process.env.REDIS_PORT || 6379;

const connection = new Redis({
  host: REDIS_HOST,
  port: REDIS_PORT,
  maxRetriesPerRequest: null,
});

// Setup Queue
const codeExecutionQueue = new Queue('code-execution-queue', { connection });

// Redis subscriber for live events
const subscriber = new Redis({ host: REDIS_HOST, port: REDIS_PORT });
subscriber.subscribe('execution-telemetry', (err, count) => {
  if (err) {
    console.error('Failed to subscribe: %s', err.message);
  } else {
    console.log(`Subscribed successfully! This client is currently subscribed to ${count} channels.`);
  }
});

subscriber.on('message', (channel, message) => {
  if (channel === 'execution-telemetry') {
    const data = JSON.parse(message);
    const { submissionId, event, payload } = data;
    // Emit live events to the submission room
    io.to(submissionId).emit(event, payload);
  }
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('join_submission', (submissionId) => {
    socket.join(submissionId);
    console.log(`Socket ${socket.id} joined room ${submissionId}`);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

app.post('/api/submit', async (req, res) => {
  try {
    const { language, sourceCode, input, timeLimitMs, memoryLimitMb, isInteractive } = req.body;

    if (!language || !sourceCode) {
      return res.status(400).json({ error: 'Language and source code are required' });
    }

    // Save submission to DB
    const submission = await prisma.submission.create({
      data: {
        language,
        sourceCode,
        problemId: 'dummy-problem-id', // In a real app, this comes from the request
      }
    });

    // Enqueue job without blocking
    await codeExecutionQueue.add('execute', {
      submissionId: submission.id,
      language,
      sourceCode,
      input,
      timeLimitMs: timeLimitMs || 2000,
      memoryLimitMb: memoryLimitMb || 256,
      isInteractive: isInteractive || false
    });

    res.json({ submissionId: submission.id });
  } catch (error) {
    console.error('Submission error:', error);
    res.status(500).json({ error: error.message || 'Internal server error', stack: error.stack });
  }
});



app.post('/api/generate-tests', async (req, res) => {
  try {
    const { sourceCode, language } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not set in backend/api-gateway/.env' });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `
      You are an expert competitive programming judge.
      Analyze the following ${language} code, figure out what problem it's trying to solve, 
      and generate a challenging Standard Input (STDIN) test case that includes edge cases.
      ONLY output the raw text for the standard input. Do not include markdown formatting, backticks, or explanations.
      
      Code:
      ${sourceCode}
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
    });

    res.json({ input: response.text.trim() });
  } catch (error) {
    console.error('AI Generation error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate test cases' });
  }
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`API Gateway listening on port ${PORT}`);
});
