import 'dotenv/config';
import { Worker } from 'bullmq';
import Redis from 'ioredis';
import fs from 'fs/promises';
import path from 'path';
import { spawn } from 'child_process';
import { runInteractive } from './interactiveRunner.js';
import { prisma } from '@cloud-ide/db';

const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
const REDIS_PORT = process.env.REDIS_PORT || 6379;

const connection = new Redis({
  host: REDIS_HOST,
  port: REDIS_PORT,
  maxRetriesPerRequest: null,
});

const publisher = new Redis({ host: REDIS_HOST, port: REDIS_PORT });

const publishEvent = (submissionId, event, payload) => {
  publisher.publish('execution-telemetry', JSON.stringify({ submissionId, event, payload }));
};

const runStandard = async (jobData, sandboxDir) => {
  const { submissionId, language, timeLimitMs, memoryLimitMb, input } = jobData;
  let command, args;

  if (language === 'cpp') {
    command = 'docker';
    args = [
      'run', '--rm', '-i', '--network', 'none',
      `--memory=${memoryLimitMb}m`, `--memory-swap=${memoryLimitMb}m`,
      '--cpus=1.0', '--pids-limit=64',
      '-v', `${sandboxDir}:/app`,
      'sandbox', 'sh', '-c', 'g++ main.cpp -o main && ./main'
    ];
  } else if (language === 'python') {
    command = 'docker';
    args = [
      'run', '--rm', '-i', '--network', 'none',
      `--memory=${memoryLimitMb}m`, `--memory-swap=${memoryLimitMb}m`,
      '--cpus=1.0', '--pids-limit=64',
      '-v', `${sandboxDir}:/app`,
      'sandbox', 'python3', 'main.py'
    ];
  } else {
    throw new Error('Unsupported language');
  }

  return new Promise((resolve, reject) => {
    publishEvent(submissionId, 'execution:status', { status: 'Running' });
    const child = spawn(command, args);

    let output = '';
    let errorOutput = '';

    if (input) {
      child.stdin.write(input);
      child.stdin.end();
    }

    child.stdout.on('data', (data) => {
      const text = data.toString();
      output += text;
      publishEvent(submissionId, 'terminal:stdout', { data: text });
    });

    child.stderr.on('data', (data) => {
      const text = data.toString();
      errorOutput += text;
      publishEvent(submissionId, 'terminal:stderr', { data: text });
    });

    // Timeout watchdog
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({ verdict: 'TIME_LIMIT_EXCEEDED' });
    }, timeLimitMs);

    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        resolve({ verdict: 'ACCEPTED', output });
      } else if (code === 137) { // 137 is SIGKILL (OOM or Timeout)
        resolve({ verdict: 'TIME_LIMIT_EXCEEDED' }); // Or memory limit
      } else {
        resolve({ verdict: 'RUNTIME_ERROR', error: errorOutput });
      }
    });
  });
};

const worker = new Worker('code-execution-queue', async (job) => {
  const { submissionId, language, sourceCode, isInteractive } = job.data;
  
  publishEvent(submissionId, 'execution:status', { status: 'Preparing Sandbox' });
  
  const sandboxDir = path.resolve('/tmp', `sandbox-${submissionId}`);
  
  try {
    await fs.mkdir(sandboxDir, { recursive: true });
    
    // Write source code
    const filename = language === 'cpp' ? 'main.cpp' : 'main.py';
    await fs.writeFile(path.join(sandboxDir, filename), sourceCode);

    let result;
    if (isInteractive) {
      result = await runInteractive(job.data, sandboxDir, publishEvent);
    } else {
      result = await runStandard(job.data, sandboxDir);
    }

    // Update DB with verdict
    await prisma.submission.update({
      where: { id: submissionId },
      data: { verdict: result.verdict }
    });

    publishEvent(submissionId, 'execution:complete', { verdict: result.verdict });

  } catch (error) {
    console.error('Execution Error:', error);
    publishEvent(submissionId, 'execution:complete', { verdict: 'RUNTIME_ERROR' });
  } finally {
    // Cleanup
    try {
      await fs.rm(sandboxDir, { recursive: true, force: true });
    } catch (e) {
      console.error('Failed to cleanup sandbox:', e);
    }
  }
}, { connection });

worker.on('ready', () => {
  console.log('Worker listening for jobs...');
});

worker.on('error', (err) => {
  console.error(err);
});
