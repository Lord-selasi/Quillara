import { useMemo, useState, useCallback } from 'react'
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
  getBezierPath,
  MarkerType,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Network, FileText, ExternalLink, X, BookOpen } from 'lucide-react'
import { useDocuments } from '@/hooks/useUploads'
import { useCitationGraph, computeLayout } from '@/hooks/useCitationGraph'
import type { GraphNode, GraphEdge } from '@/hooks/useCitationGraph'

// ---------------------------------------------------------------------------
// Edge colors
// ---------------------------------------------------------------------------

const EDGE_COLORS: Record<string, string> = {
  reference: '#818cf8',
  citation: '#34d399',
  recommendation: '#475569',
}

// ---------------------------------------------------------------------------
// Custom nodes
// ---------------------------------------------------------------------------

function UploadedNode({ data, selected }: NodeProps) {
  const d = data as unknown as GraphNode
  return (
    <div className={`relative max-w-[190px] rounded-xl border-2 bg-slate-900 px-3 py-2.5 shadow-lg transition-all ${selected ? 'border-violet-300 shadow-violet-400/40' : 'border-violet-500 shadow-violet-900/30'}`}>
      <Handle type="target" position={Position.Top} className="!bg-violet-400 !border-none !w-2 !h-2" />
      <div className="flex items-start gap-1.5">
        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-400" />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold leading-tight text-white" title={d.label}>
            {d.label.length > 60 ? d.label.slice(0, 60) + '…' : d.label}
          </p>
          {d.authors && (
            <p className="mt-0.5 truncate text-[10px] text-slate-400">{d.authors as string}</p>
          )}
          {d.year && <p className="mt-0.5 text-[10px] text-violet-400">{d.year as string}</p>}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-violet-400 !border-none !w-2 !h-2" />
    </div>
  )
}

function ExternalNode({ data, selected }: NodeProps) {
  const d = data as unknown as GraphNode
  const citations = d.citationCount as number | undefined
  const size = citations
    ? citations > 1000 ? 'large' : citations > 100 ? 'medium' : 'small'
    : 'small'

  const sizeClass = size === 'large'
    ? 'max-w-[160px]'
    : size === 'medium'
    ? 'max-w-[140px]'
    : 'max-w-[125px]'

  return (
    <div className={`relative ${sizeClass} rounded-lg border bg-slate-800/80 px-2.5 py-2 shadow-md transition-all ${selected ? 'border-slate-400' : 'border-slate-600'}`}>
      <Handle type="target" position={Position.Top} className="!bg-slate-500 !border-none !w-1.5 !h-1.5" />
      <div className="flex items-start gap-1">
        <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-slate-400 flex-shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-[10px] font-medium leading-tight text-slate-200" title={d.label as string}>
            {(d.label as string).length > 45 ? (d.label as string).slice(0, 45) + '…' : d.label as string}
          </p>
          {d.year && <p className="text-[9px] text-slate-500">{d.year as string}</p>}
          {citations != null && citations > 0 && (
            <p className="text-[9px] text-slate-500">{citations.toLocaleString()} cited</p>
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

function CitationEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps) {
  const relation = (data as unknown as GraphEdge)?.relation ?? 'reference'
  const color = EDGE_COLORS[relation] ?? '#475569'
  const [edgePath] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      style={{
        stroke: color,
        strokeWidth: 1.5,
        strokeDasharray: relation === 'recommendation' ? '4 3' : undefined,
      }}
    />
  )
}

const edgeTypes = { citation: CitationEdge }

// ---------------------------------------------------------------------------
// Details panel
// ---------------------------------------------------------------------------

function DetailsPanel({ node, onClose }: { node: GraphNode; onClose: () => void }) {
  const isUploaded = node.type === 'uploaded'
  const ssUrl = node.semanticScholarId
    ? `https://www.semanticscholar.org/paper/${node.semanticScholarId as string}`
    : null

  return (
    <div className="absolute right-0 top-0 bottom-0 z-20 w-72 rounded-r-2xl border-l border-slate-700 bg-slate-900/98 p-5 shadow-2xl backdrop-blur-sm overflow-y-auto">
      <div className="flex items-start justify-between gap-2 mb-4">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${isUploaded ? 'bg-violet-950 text-violet-300 border border-violet-800' : 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
          {isUploaded ? <FileText className="h-2.5 w-2.5" /> : <ExternalLink className="h-2.5 w-2.5" />}
          {isUploaded ? 'Your paper' : 'External paper'}
        </span>
        <button onClick={onClose} className="shrink-0 rounded-md p-1 text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <h3 className="text-sm font-semibold text-white leading-snug mb-2">{node.label as string}</h3>

      {node.authors && (
        <p className="text-[11px] text-slate-400 mb-1">{node.authors as string}</p>
      )}
      {node.year && (
        <p className="text-[11px] text-violet-400 mb-3">{node.year as string}</p>
      )}

      {node.citationCount != null && (node.citationCount as number) > 0 && (
        <div className="mb-3 rounded-lg bg-slate-800 px-3 py-2">
          <p className="text-[10px] text-slate-500 mb-0.5">Citation count</p>
          <p className="text-sm font-semibold text-white">{(node.citationCount as number).toLocaleString()}</p>
        </div>
      )}

      {node.abstract && (
        <div className="mb-3">
          <p className="text-[10px] font-medium text-slate-500 mb-1 uppercase tracking-wide">Abstract</p>
          <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-6">{node.abstract as string}</p>
        </div>
      )}

      <div className="mt-4 space-y-2">
        {node.openAccessUrl && (
          <a
            href={node.openAccessUrl as string}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-lg border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-[11px] font-medium text-emerald-400 hover:bg-emerald-950/70 transition"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Read full paper
          </a>
        )}
        {ssUrl && (
          <a
            href={ssUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-[11px] font-medium text-slate-300 hover:bg-slate-700 transition"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View on Semantic Scholar
          </a>
        )}
      </div>
    </div>
  )
}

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
          <div className="h-px w-6 bg-indigo-400" />
          <span className="text-slate-400">References</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-px w-6 bg-emerald-400" />
          <span className="text-slate-400">Cites your paper</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-px w-6 border-t border-dashed border-slate-500" />
          <span className="text-slate-400">Recommended</span>
        </div>
        <div className="mt-1 border-t border-slate-800 pt-1.5 text-[10px] text-slate-500">
          Click any node for details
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
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)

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

  // Nodes connected to the hovered node (for highlight logic)
  const connectedIds = useMemo(() => {
    if (!hoveredNodeId) return null
    const ids = new Set<string>([hoveredNodeId])
    visibleEdges.forEach(e => {
      if (e.source === hoveredNodeId) ids.add(e.target)
      if (e.target === hoveredNodeId) ids.add(e.source)
    })
    return ids
  }, [hoveredNodeId, visibleEdges])

  const flowNodes = useMemo(
    () =>
      visibleNodes.map(n => ({
        id: n.id,
        type: n.type,
        position: positions[n.id] ?? { x: 0, y: 0 },
        data: n,
        draggable: true,
        selected: selectedNode?.id === n.id,
        style: connectedIds && !connectedIds.has(n.id)
          ? { opacity: 0.2, transition: 'opacity 0.15s' }
          : { opacity: 1, transition: 'opacity 0.15s' },
      })),
    [visibleNodes, positions, selectedNode, connectedIds],
  )

  const flowEdges = useMemo(
    () =>
      visibleEdges.map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'citation',
        data: e,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 10,
          height: 10,
          color: EDGE_COLORS[e.relation] ?? '#475569',
        },
        animated: e.relation === 'citation',
        style: connectedIds && !(connectedIds.has(e.source) && connectedIds.has(e.target))
          ? { opacity: 0.1, transition: 'opacity 0.15s' }
          : { opacity: 1, transition: 'opacity 0.15s' },
      })),
    [visibleEdges, connectedIds],
  )

  const onNodeClick = useCallback((_: React.MouseEvent, node: { data: unknown }) => {
    const d = node.data as unknown as GraphNode
    setSelectedNode(prev => prev?.id === d.id ? null : d)
  }, [])

  const onPaneClick = useCallback(() => {
    setSelectedNode(null)
  }, [])

  const onNodeMouseEnter = useCallback((_: React.MouseEvent, node: { id: string }) => {
    setHoveredNodeId(node.id)
  }, [])

  const onNodeMouseLeave = useCallback(() => {
    setHoveredNodeId(null)
  }, [])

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
          onClick={() => { setShowExternal(v => !v); setSelectedNode(null) }}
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
              onNodeClick={onNodeClick}
              onPaneClick={onPaneClick}
              onNodeMouseEnter={onNodeMouseEnter}
              onNodeMouseLeave={onNodeMouseLeave}
              fitView
              fitViewOptions={{ padding: 0.15 }}
              minZoom={0.15}
              maxZoom={2.5}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#1e293b" gap={24} />
              <Controls className="!border-slate-700 !bg-slate-900 !shadow-none [&>button]:!border-slate-700 [&>button]:!bg-slate-900 [&>button]:!text-slate-400 [&>button:hover]:!bg-slate-800" />
              <MiniMap
                nodeColor={n => (n.type === 'uploaded' ? '#7c3aed' : '#334155')}
                maskColor="rgba(15,23,42,0.75)"
                className="!border-slate-700 !bg-slate-900"
              />
            </ReactFlow>
            <Legend />
            {selectedNode && (
              <DetailsPanel node={selectedNode} onClose={() => setSelectedNode(null)} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
