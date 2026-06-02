import { useMemo, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  type NodeProps,
  type EdgeProps,
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  MarkerType,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Network, FileText, ExternalLink } from 'lucide-react'
import { useDocuments } from '@/hooks/useUploads'
import { useCitationGraph, computeLayout } from '@/hooks/useCitationGraph'
import type { GraphNode, GraphEdge } from '@/hooks/useCitationGraph'

// ---------------------------------------------------------------------------
// Custom nodes
// ---------------------------------------------------------------------------

function UploadedNode({ data }: NodeProps) {
  const d = data as unknown as GraphNode
  return (
    <div className="relative max-w-[180px] rounded-xl border-2 border-violet-500 bg-slate-900 px-3 py-2.5 shadow-lg shadow-violet-900/30">
      <Handle type="target" position={Position.Top} className="!bg-violet-400 !border-none !w-2 !h-2" />
      <div className="flex items-start gap-1.5">
        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-400" />
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold leading-tight text-white" title={d.label}>
            {d.label.length > 55 ? d.label.slice(0, 55) + '…' : d.label}
          </p>
          {d.authors && (
            <p className="mt-0.5 truncate text-[10px] text-slate-400">{d.authors}</p>
          )}
          {d.year && <p className="text-[10px] text-violet-400">{d.year}</p>}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-violet-400 !border-none !w-2 !h-2" />
    </div>
  )
}

function ExternalNode({ data }: NodeProps) {
  const d = data as unknown as GraphNode
  return (
    <div className="relative max-w-[150px] rounded-lg border border-slate-600 bg-slate-800/80 px-2.5 py-2 shadow-md">
      <Handle type="target" position={Position.Top} className="!bg-slate-500 !border-none !w-1.5 !h-1.5" />
      <div className="flex items-start gap-1">
        <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
        <div className="min-w-0">
          <p className="truncate text-[10px] font-medium leading-tight text-slate-200" title={d.label}>
            {d.label.length > 50 ? d.label.slice(0, 50) + '…' : d.label}
          </p>
          {d.year && <p className="text-[9px] text-slate-500">{d.year}</p>}
          {d.citationCount != null && d.citationCount > 0 && (
            <p className="text-[9px] text-slate-500">{d.citationCount.toLocaleString()} citations</p>
          )}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-slate-500 !border-none !w-1.5 !h-1.5" />
    </div>
  )
}

const nodeTypes = { uploaded: UploadedNode, external: ExternalNode }

// ---------------------------------------------------------------------------
// Custom edge
// ---------------------------------------------------------------------------

const EDGE_COLORS: Record<string, string> = {
  reference: '#818cf8',  // violet
  citation: '#34d399',   // emerald
  recommendation: '#94a3b8', // slate
}

function CitationEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps) {
  const relation = (data as unknown as GraphEdge)?.relation ?? 'reference'
  const color = EDGE_COLORS[relation] ?? '#94a3b8'
  const [edgePath, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={{ stroke: color, strokeWidth: 1.5, strokeDasharray: relation === 'recommendation' ? '5 4' : undefined }} />
      <EdgeLabelRenderer>
        <span
          style={{ transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)`, color, backgroundColor: '#0f172a' }}
          className="nodrag nopan pointer-events-none absolute rounded px-1 py-0.5 text-[9px] font-medium"
        />
      </EdgeLabelRenderer>
    </>
  )
}

const edgeTypes = { citation: CitationEdge }

// ---------------------------------------------------------------------------
// Legend
// ---------------------------------------------------------------------------

function Legend() {
  return (
    <div className="absolute bottom-4 left-4 z-10 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-3 text-xs shadow-lg backdrop-blur-sm">
      <p className="mb-2 font-semibold text-slate-300">Legend</p>
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm border-2 border-violet-500 bg-slate-900" />
          <span className="text-slate-400">Your paper</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm border border-slate-600 bg-slate-800" />
          <span className="text-slate-400">External paper</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-px w-6 bg-violet-400" />
          <span className="text-slate-400">References</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-px w-6 bg-emerald-400" />
          <span className="text-slate-400">Cites your paper</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-px w-6 border-t border-dashed border-slate-400" />
          <span className="text-slate-400">Recommended</span>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function CitationGraphPage() {
  const { data: documents = [] } = useDocuments()
  const { nodes: rawNodes, edges: rawEdges, isLoading } = useCitationGraph(documents)
  const [showExternal, setShowExternal] = useState(true)

  const positions = useMemo(
    () => computeLayout(rawNodes, rawEdges),
    [rawNodes, rawEdges],
  )

  const visibleNodes = useMemo(
    () => (showExternal ? rawNodes : rawNodes.filter(n => n.type === 'uploaded')),
    [rawNodes, showExternal],
  )

  const visibleEdges = useMemo(() => {
    if (showExternal) return rawEdges
    return rawEdges.filter(e => !e.source.startsWith('ext-') && !e.target.startsWith('ext-'))
  }, [rawEdges, showExternal])

  const flowNodes = useMemo(
    () =>
      visibleNodes.map(n => ({
        id: n.id,
        type: n.type,
        position: positions[n.id] ?? { x: 0, y: 0 },
        data: n,
        draggable: true,
      })),
    [visibleNodes, positions],
  )

  const flowEdges = useMemo(
    () =>
      visibleEdges.map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'citation',
        data: e,
        markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12, color: EDGE_COLORS[e.relation] ?? '#94a3b8' },
        animated: e.relation === 'citation',
      })),
    [visibleEdges],
  )

  const readyCount = documents.filter(d => d.status === 'ready').length

  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Network className="mb-4 h-12 w-12 text-slate-600" />
        <h2 className="text-lg font-semibold text-slate-200">No papers uploaded yet</h2>
        <p className="mt-1 text-sm text-slate-500">Upload papers to see their citation network.</p>
      </div>
    )
  }

  if (readyCount === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Network className="mb-4 h-12 w-12 text-slate-600" />
        <h2 className="text-lg font-semibold text-slate-200">Papers still processing</h2>
        <p className="mt-1 text-sm text-slate-500">Come back once your papers finish processing.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Citation Network</h1>
          <p className="text-sm text-slate-500">
            {rawNodes.filter(n => n.type === 'uploaded').length} papers &middot;{' '}
            {rawEdges.length} connections
          </p>
        </div>
        <button
          onClick={() => setShowExternal(v => !v)}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            showExternal
              ? 'border-violet-600 bg-violet-950/60 text-violet-300'
              : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          {showExternal ? 'Hide' : 'Show'} external papers
        </button>
      </div>

      <div className="relative h-[calc(100vh-220px)] min-h-[500px] overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-600 border-t-violet-400" />
          </div>
        ) : (
          <>
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.2}
              maxZoom={2}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#1e293b" gap={24} />
              <Controls className="!border-slate-700 !bg-slate-900 !shadow-none [&>button]:!border-slate-700 [&>button]:!bg-slate-900 [&>button]:!text-slate-400 [&>button:hover]:!bg-slate-800" />
              <MiniMap
                nodeColor={n => (n.type === 'uploaded' ? '#7c3aed' : '#334155')}
                maskColor="rgba(15,23,42,0.7)"
                className="!border-slate-700 !bg-slate-900"
              />
            </ReactFlow>
            <Legend />
          </>
        )}
      </div>
    </div>
  )
}
