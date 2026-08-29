'use client';

import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { io } from 'socket.io-client';

export default function MonacoWorkspace() {
  const [language, setLanguage] = useState('cpp');
  const [sourceCode, setSourceCode] = useState('#include <iostream>\\n\\nint main() {\\n    std::cout << "Hello World!";\\n    return 0;\\n}');
  const [input, setInput] = useState('');
  const [terminalOutput, setTerminalOutput] = useState([]);
  const [status, setStatus] = useState('Idle');
  const [verdict, setVerdict] = useState('');
  const [queries, setQueries] = useState({ count: 0, max: 30 });
  const [isInteractive, setIsInteractive] = useState(false);
  const [submissionId, setSubmissionId] = useState(null);

  const socketRef = useRef(null);

  useEffect(() => {
    socketRef.current = io('http://localhost:4000');

    socketRef.current.on('connect', () => {
      console.log('Connected to API Gateway');
    });

    socketRef.current.on('execution:status', (payload) => setStatus(payload.status));
    
    socketRef.current.on('terminal:stdout', (payload) => {
      setTerminalOutput(prev => [...prev, { type: 'stdout', text: payload.data }]);
    });
    
    socketRef.current.on('terminal:stderr', (payload) => {
      setTerminalOutput(prev => [...prev, { type: 'stderr', text: payload.data }]);
    });

    socketRef.current.on('judge:query_count', (payload) => {
      setQueries({ count: payload.count, max: payload.max });
    });

    socketRef.current.on('execution:complete', (payload) => {
      setStatus('Completed');
      setVerdict(payload.verdict);
    });

    return () => {
      socketRef.current.disconnect();
    };
  }, []);

  const runCode = async (interactiveMode) => {
    setTerminalOutput([]);
    setStatus('Submitting...');
    setVerdict('');
    setQueries({ count: 0, max: 30 });
    setIsInteractive(interactiveMode);

    try {
      const res = await fetch('http://localhost:4000/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          sourceCode,
          input,
          isInteractive: interactiveMode,
          timeLimitMs: 2000,
          memoryLimitMb: 256
        })
      });

      const data = await res.json();
      setSubmissionId(data.submissionId);
      socketRef.current.emit('join_submission', data.submissionId);
    } catch (err) {
      console.error(err);
      setStatus('Failed to submit');
    }
  };

  return (
    <div className="flex flex-col h-screen bg-gray-900 text-white font-sans">
      <div className="flex items-center justify-between p-4 bg-gray-800 border-b border-gray-700">
        <h1 className="text-xl font-bold">Distributed Cloud IDE</h1>
        <div className="flex space-x-4">
          <select 
            value={language} 
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded px-3 py-1"
          >
            <option value="cpp">C++</option>
            <option value="python">Python 3</option>
          </select>
          <button 
            onClick={() => runCode(false)}
            className="bg-blue-600 hover:bg-blue-700 px-4 py-1 rounded font-medium"
          >
            Run Code
          </button>
          <button 
            onClick={() => runCode(true)}
            className="bg-purple-600 hover:bg-purple-700 px-4 py-1 rounded font-medium"
          >
            Interactive Run
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-1/2 border-r border-gray-700">
          <Editor
            height="100%"
            language={language}
            theme="vs-dark"
            value={sourceCode}
            onChange={setSourceCode}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
            }}
          />
        </div>

        <div className="w-1/2 flex flex-col">
          <div className="h-1/3 p-4 border-b border-gray-700 flex flex-col">
            <h2 className="text-sm font-semibold mb-2 text-gray-400">Standard Input</h2>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 bg-gray-800 border border-gray-700 rounded p-2 text-sm font-mono resize-none focus:outline-none focus:border-blue-500"
              placeholder="Enter input here..."
            />
          </div>

          <div className="flex-1 p-4 flex flex-col bg-black overflow-hidden">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-sm font-semibold text-gray-400">Terminal Output</h2>
              <div className="flex space-x-3 text-sm">
                <span className="text-blue-400">Status: {status}</span>
                {isInteractive && (
                  <span className="text-yellow-400">
                    Queries: {queries.count} / {queries.max}
                  </span>
                )}
                {verdict && (
                  <span className={\`font-bold \${verdict === 'ACCEPTED' ? 'text-green-500' : 'text-red-500'}\`}>
                    Verdict: {verdict}
                  </span>
                )}
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto font-mono text-sm">
              {terminalOutput.map((log, i) => (
                <div key={i} className={log.type === 'stderr' ? 'text-red-400' : 'text-gray-300'}>
                  {log.text}
                </div>
              ))}
              {terminalOutput.length === 0 && (
                <div className="text-gray-600 italic">No output yet. Run the code to see results.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
