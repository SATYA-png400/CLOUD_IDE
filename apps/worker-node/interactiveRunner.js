import { spawn } from 'child_process';

export const runInteractive = async (jobData, sandboxDir, publishEvent) => {
  const { submissionId, language, timeLimitMs, memoryLimitMb } = jobData;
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
  }

  return new Promise((resolve) => {
    publishEvent(submissionId, 'execution:status', { status: 'Running Interactive' });
    
    // The user's untrusted process
    const userProcess = spawn(command, args);
    
    // A mock referee/judge process (In reality, this would be a compiled referee binary)
    // For demonstration, a simple referee in node that replies to queries
    const refereeProcess = spawn('node', ['-e', `
      const readline = require('readline');
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      let hiddenNumber = 42;
      rl.on('line', (line) => {
        let guess = parseInt(line.trim());
        if (guess === hiddenNumber) {
          console.log('CORRECT');
          process.exit(0);
        } else if (guess < hiddenNumber) {
          console.log('HIGHER');
        } else {
          console.log('LOWER');
        }
      });
    `]);

    let queries = 0;
    const MAX_QUERIES = 30;

    // user stdout -> referee stdin
    userProcess.stdout.on('data', (data) => {
      const text = data.toString();
      publishEvent(submissionId, 'terminal:stdout', { data: \`[User] \${text}\` });
      
      const lines = text.trim().split('\\n');
      for (const _ of lines) {
        queries++;
        publishEvent(submissionId, 'judge:query_count', { count: queries, max: MAX_QUERIES });
        
        if (queries > MAX_QUERIES) {
          userProcess.kill('SIGKILL');
          refereeProcess.kill('SIGKILL');
          resolve({ verdict: 'QUERY_LIMIT_EXCEEDED' });
          return;
        }
      }
      refereeProcess.stdin.write(data);
    });

    // referee stdout -> user stdin
    refereeProcess.stdout.on('data', (data) => {
      const text = data.toString();
      publishEvent(submissionId, 'terminal:stdout', { data: \`[Judge] \${text}\` });
      userProcess.stdin.write(data);
    });

    userProcess.stderr.on('data', (data) => {
      publishEvent(submissionId, 'terminal:stderr', { data: data.toString() });
    });

    const timeout = setTimeout(() => {
      userProcess.kill('SIGKILL');
      refereeProcess.kill('SIGKILL');
      resolve({ verdict: 'TIME_LIMIT_EXCEEDED' });
    }, timeLimitMs);

    let resolved = false;

    refereeProcess.on('close', (code) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        userProcess.kill('SIGKILL');
        resolve({ verdict: code === 0 ? 'ACCEPTED' : 'WRONG_ANSWER' });
      }
    });

    userProcess.on('close', (code) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        refereeProcess.kill('SIGKILL');
        if (code === 137) {
            resolve({ verdict: 'TIME_LIMIT_EXCEEDED' });
        } else if (code !== 0) {
            resolve({ verdict: 'RUNTIME_ERROR' });
        } else {
            resolve({ verdict: 'WRONG_ANSWER' });
        }
      }
    });
  });
};
