'use client';

import React, { useState, useCallback } from 'react';
import ReactFlow, { 
  Background, 
  Controls, 
  applyNodeChanges, 
  applyEdgeChanges,
  addEdge
} from 'reactflow';
import 'reactflow/dist/style.css';

const initialNodes = [
  { id: 'P1', type: 'default', position: { x: 100, y: 100 }, data: { label: 'Process 1' }, style: { background: '#2563eb', color: 'white', borderRadius: '50%' } },
  { id: 'P2', type: 'default', position: { x: 300, y: 100 }, data: { label: 'Process 2' }, style: { background: '#2563eb', color: 'white', borderRadius: '50%' } },
  { id: 'R1', type: 'default', position: { x: 100, y: 250 }, data: { label: 'Resource A' }, style: { background: '#16a34a', color: 'white' } },
  { id: 'R2', type: 'default', position: { x: 300, y: 250 }, data: { label: 'Resource B' }, style: { background: '#16a34a', color: 'white' } },
];

const initialEdges = [
  { id: 'e1', source: 'P1', target: 'R1', animated: true, label: 'Requests' },
  { id: 'e2', source: 'R1', target: 'P2', animated: false, label: 'Assigned to' },
];

// DFS Cycle Detection
const detectCycle = (nodes, edges) => {
  const adjList = {};
  nodes.forEach(n => adjList[n.id] = []);
  edges.forEach(e => {
    if (adjList[e.source]) adjList[e.source].push(e.target);
  });

  const visited = new Set();
  const recStack = new Set();
  let cycleFound = false;

  const dfs = (node) => {
    if (!visited.has(node)) {
      visited.add(node);
      recStack.add(node);

      for (const neighbor of (adjList[node] || [])) {
        if (!visited.has(neighbor) && dfs(neighbor)) {
          return true;
        } else if (recStack.has(neighbor)) {
          return true;
        }
      }
    }
    recStack.delete(node);
    return false;
  };

  for (const node of nodes) {
    if (dfs(node.id)) {
      cycleFound = true;
      break;
    }
  }

  return cycleFound;
};

export default function RagVisualizer() {
  const [nodes, setNodes] = useState(initialNodes);
  const [edges, setEdges] = useState(initialEdges);
  const [hasCycle, setHasCycle] = useState(false);

  const onNodesChange = useCallback(
    (changes) => setNodes((nds) => applyNodeChanges(changes, nds)),
    []
  );

  const onEdgesChange = useCallback(
    (changes) => {
      const newEdges = applyEdgeChanges(changes, edges);
      setEdges(newEdges);
      setHasCycle(detectCycle(nodes, newEdges));
    },
    [edges, nodes]
  );

  const onConnect = useCallback(
    (params) => {
      const newEdges = addEdge({ ...params, animated: params.source.startsWith('P') }, edges);
      setEdges(newEdges);
      
      const cycle = detectCycle(nodes, newEdges);
      setHasCycle(cycle);

      if (cycle) {
        // Highlight edges in red if deadlock detected
        setEdges(newEdges.map(e => ({ ...e, style: { stroke: 'red', strokeWidth: 2 } })));
      } else {
        setEdges(newEdges.map(e => ({ ...e, style: { stroke: '#b1b1b7' } })));
      }
    },
    [edges, nodes]
  );

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <div className="p-4 bg-white border-b flex justify-between items-center shadow-sm">
        <h1 className="text-xl font-bold text-gray-800">Concurrency Visualizer (RAG)</h1>
        <p className="text-sm text-gray-500">Drag to connect nodes. P = Process, R = Resource</p>
      </div>
      
      {hasCycle && (
        <div className="bg-red-500 text-white text-center py-2 font-bold px-4">
          ⚠️ Deadlock / Mutual Exclusion Breach Detected (Cycle Found) ⚠️
        </div>
      )}

      <div className="flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background color="#ccc" gap={16} />
          <Controls />
        </ReactFlow>
      </div>
    </div>
  );
}
