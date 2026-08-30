'use client';

import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { io } from 'socket.io-client';

export default function MonacoWorkspace() {
  const [language, setLanguage] = useState('cpp');
  const [sourceCode, setSourceCode] = useState('#include <iostream>\n\nint main() {\n    std::cout << "Hello World!";\n    return 0;\n}');
  const [input, setInput] = useState('');
  const [terminalOutput, setTerminalOutput] = useState([]);
  const [status, setStatus] = useState('Idle');
  const [verdict, setVerdict] = useState('');
  const [queries, setQueries] = useState({ count: 0, max: 30 });
  const [isInteractive, setIsInteractive] = useState(false);
  const [submissionId, setSubmissionId] = useState(null);

  const socketRef = useRef(null);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    socketRef.current = io(apiUrl);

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
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const res = await fetch(`${apiUrl}/api/submit`, {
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

  const [isGenerating, setIsGenerating] = useState(false);
  const generateTestCases = async () => {
    setIsGenerating(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const res = await fetch(`${apiUrl}/api/generate-tests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceCode, language })
      });
      const data = await res.json();
      if (data.error) {
        alert("AI Error: " + data.error);
      } else {
        setInput(data.input);
      }
    } catch (err) {
      alert("Failed to connect to AI");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50 text-gray-900 font-sans">
      <div className="flex items-center justify-between p-4 bg-white border-b border-gray-200 shadow-sm">
        <h1 className="text-xl font-bold text-gray-800">Distributed Cloud IDE</h1>
        <div className="flex space-x-4">
          <select 
            value={language} 
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-white border border-gray-300 text-gray-800 rounded px-3 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="cpp">C++</option>
            <option value="python">Python 3</option>
          </select>
          <button 
            onClick={() => runCode(false)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1 rounded font-medium transition-colors"
          >
            Run Code
          </button>
          <button 
            onClick={() => runCode(true)}
            className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-1 rounded font-medium transition-colors"
          >
            Interactive Run
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-1/2 border-r border-gray-200 bg-white">
          <Editor
            height="100%"
            language={language}
            theme="light"
            value={sourceCode}
            onChange={setSourceCode}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              padding: { top: 16 }
            }}
          />
        </div>

        <div className="w-1/2 flex flex-col bg-gray-50">
          <div className="h-1/3 p-4 border-b border-gray-200 flex flex-col bg-white">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wider">Standard Input</h2>
              <button 
                onClick={generateTestCases}
                disabled={isGenerating}
                className="text-xs bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200 px-3 py-1 rounded font-medium transition-colors"
              >
                {isGenerating ? "⏳ Generating..." : "✨ AI Generate Edge Cases"}
              </button>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 bg-gray-50 border border-gray-200 text-gray-800 rounded p-3 text-sm font-mono resize-none focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
              placeholder="Enter input here..."
            />
          </div>

          <div className="flex-1 p-4 flex flex-col bg-white overflow-hidden">
            <div className="flex justify-between items-center mb-3 border-b border-gray-100 pb-2">
              <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wider">Terminal Output</h2>
              <div className="flex space-x-3 text-sm font-medium">
                <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded">Status: {status}</span>
                {isInteractive && (
                  <span className="text-purple-600 bg-purple-50 px-2 py-0.5 rounded">
                    Queries: {queries.count} / {queries.max}
                  </span>
                )}
                {verdict && (
                  <span className={`px-2 py-0.5 rounded ${verdict === 'ACCEPTED' ? 'text-green-700 bg-green-50' : 'text-red-700 bg-red-50'}`}>
                    Verdict: {verdict}
                  </span>
                )}
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto font-mono text-sm bg-gray-900 rounded-lg p-4 shadow-inner">
              {terminalOutput.map((log, i) => (
                <div key={i} className={log.type === 'stderr' ? 'text-red-400' : 'text-green-400'}>
                  {log.text}
                </div>
              ))}
              {terminalOutput.length === 0 && (
                <div className="text-gray-500 italic">No output yet. Run the code to see results.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
