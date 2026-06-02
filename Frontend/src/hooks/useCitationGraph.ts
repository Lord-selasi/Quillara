import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { uploadsApi } from '@/api/uploads'
import type { Document, RelatedPaper, CitationMetadata } from '@/types/document'

export interface GraphNode extends Record<string, unknown> {
  id: string
  type: 'uploaded' | 'external'
  label: string
  authors: string
  year: string | number | null
  docId?: number
  citationCount?: number
  abstract?: string | null
  semanticScholarId?: string
  doi?: string | null
  openAccessUrl?: string | null
}

export interface GraphEdge extends Record<string, unknown> {
  id: string
  source: string
  target: string
  relation: 'reference' | 'citation' | 'recommendation'
}

export interface CitationGraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
  isLoading: boolean
}

const MAX_EXTERNAL = 25

export function useCitationGraph(documents: Document[]): CitationGraphData {
  const ready = documents.filter(d => d.status === 'ready')

  const relatedQueries = useQueries({
    queries: ready.map(doc => ({
      queryKey: ['uploads', doc.id, 'related-papers'],
      queryFn: () => uploadsApi.getRelatedPapers(doc.id),
      staleTime: 30 * 60 * 1000,
      retry: false,
    })),
  })

  const citationQueries = useQueries({
    queries: ready.map(doc => ({
      queryKey: ['uploads', doc.id, 'citation'],
      queryFn: () => uploadsApi.getCitation(doc.id),
      staleTime: Infinity,
    })),
  })

  const isLoading =
    relatedQueries.some(q => q.isLoading) ||
    citationQueries.some(q => q.isLoading)

  // Stable string keys — only change when actual query data updates, not on every re-render.
  // This prevents computeLayout from running and React Flow from receiving new node references
  // on unrelated state changes (e.g. selectedNode, hoveredNodeId).
  const relatedKey = relatedQueries.map(q => q.dataUpdatedAt).join(',')
  const citationKey = citationQueries.map(q => q.dataUpdatedAt).join(',')
  const readyKey = ready.map(d => d.id).join(',')

  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo((): CitationGraphData => {
    if (isLoading || ready.length === 0) {
      return { nodes: [], edges: [], isLoading }
    }

    const doiToDocId = new Map<string, number>()
    citationQueries.forEach((q, i) => {
      const meta = q.data as CitationMetadata | undefined
      if (meta?.doi) doiToDocId.set(meta.doi.toLowerCase(), ready[i].id)
    })

    const uploadedNodes: GraphNode[] = ready.map((doc, i) => {
      const meta = citationQueries[i].data as CitationMetadata | undefined
      return {
        id: `doc-${doc.id}`,
        type: 'uploaded',
        label: meta?.title || doc.original_filename.replace(/\.[^.]+$/, ''),
        authors: meta?.authors || '',
        year: meta?.year || null,
        docId: doc.id,
        doi: meta?.doi || null,
      }
    })

    const edges: GraphEdge[] = []
    const externalMap = new Map<string, GraphNode & { refCount: number }>()
    const seenEdges = new Set<string>()

    relatedQueries.forEach((q, i) => {
      const papers = (q.data as RelatedPaper[] | undefined) ?? []
      const srcDocId = ready[i].id
      const srcId = `doc-${srcDocId}`

      papers.forEach(paper => {
        const matchedDocId = paper.doi
          ? doiToDocId.get(paper.doi.toLowerCase())
          : undefined

        if (matchedDocId && matchedDocId !== srcDocId) {
          const tgtId = `doc-${matchedDocId}`
          const [from, to] =
            paper.relation === 'reference' ? [srcId, tgtId] : [tgtId, srcId]
          const edgeKey = `${from}→${to}`
          if (!seenEdges.has(edgeKey)) {
            seenEdges.add(edgeKey)
            edges.push({ id: edgeKey, source: from, target: to, relation: paper.relation })
          }
        } else {
          const extId = `ext-${paper.paper_id}`
          const existing = externalMap.get(extId)
          if (existing) {
            existing.refCount += 1
          } else {
            externalMap.set(extId, {
              id: extId,
              type: 'external',
              label: paper.title,
              authors: paper.authors.slice(0, 3).join(', '),
              year: paper.year,
              citationCount: paper.citation_count,
              abstract: paper.abstract,
              semanticScholarId: paper.paper_id,
              doi: paper.doi,
              openAccessUrl: paper.open_access_url,
              refCount: 1,
            })
          }

          const [from, to] =
            paper.relation === 'reference' ? [srcId, extId] : [extId, srcId]
          const edgeKey = `${from}→${to}-${paper.relation}`
          if (!seenEdges.has(edgeKey)) {
            seenEdges.add(edgeKey)
            edges.push({ id: edgeKey, source: from, target: to, relation: paper.relation })
          }
        }
      })
    })

    const externalNodes = Array.from(externalMap.values())
      .sort((a, b) => b.refCount - a.refCount || (b.citationCount ?? 0) - (a.citationCount ?? 0))
      .slice(0, MAX_EXTERNAL)

    const keptExtIds = new Set(externalNodes.map(n => n.id))
    const filteredEdges = edges.filter(e =>
      !e.source.startsWith('ext-') && !e.target.startsWith('ext-')
        ? true
        : keptExtIds.has(e.source) || keptExtIds.has(e.target),
    )

    return {
      nodes: [...uploadedNodes, ...externalNodes],
      edges: filteredEdges,
      isLoading: false,
    }
  }, [isLoading, readyKey, relatedKey, citationKey]) // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------------------------------------------------------------------------
// Force-directed layout (Fruchterman-Reingold)
// ---------------------------------------------------------------------------

export function computeLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
): Record<string, { x: number; y: number }> {
  if (nodes.length === 0) return {}

  const pos: Record<string, { x: number; y: number }> = {}

  // Deterministic circular init — slight offset breaks perfect symmetry
  const initR = Math.max(150, nodes.length * 28)
  nodes.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / nodes.length
    pos[node.id] = {
      x: Math.cos(angle) * initR + Math.sin(i * 1.3) * 8,
      y: Math.sin(angle) * initR + Math.cos(i * 0.7) * 8,
    }
  })

  // Virtual edges between uploaded nodes keep them from drifting apart
  const uploadedIds = nodes.filter(n => n.type === 'uploaded').map(n => n.id)
  const allEdges = [...edges]
  for (let i = 0; i < uploadedIds.length; i++) {
    for (let j = i + 1; j < uploadedIds.length; j++) {
      allEdges.push({ id: `__group-${i}-${j}`, source: uploadedIds[i], target: uploadedIds[j], relation: 'recommendation' })
    }
  }

  const area = Math.max(nodes.length * 55000, 800 * 600)
  const k = Math.sqrt(area / nodes.length) * 0.85
  const gravity = 0.06
  const ITER = 180
  let temp = Math.sqrt(area) * 0.1
  const cooling = Math.pow(0.01 / temp, 1 / ITER)

  for (let iter = 0; iter < ITER; iter++) {
    const disp: Record<string, { x: number; y: number }> = {}
    nodes.forEach(n => { disp[n.id] = { x: 0, y: 0 } })

    // Repulsion
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j]
        const dx = pos[a.id].x - pos[b.id].x
        const dy = pos[a.id].y - pos[b.id].y
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 0.1)
        const f = (k * k) / dist
        const fx = (dx / dist) * f, fy = (dy / dist) * f
        disp[a.id].x += fx; disp[a.id].y += fy
        disp[b.id].x -= fx; disp[b.id].y -= fy
      }
    }

    // Attraction along edges
    allEdges.forEach(e => {
      const s = pos[e.source], t = pos[e.target]
      if (!s || !t) return
      const dx = s.x - t.x, dy = s.y - t.y
      const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 0.1)
      const f = (dist * dist) / k
      const fx = (dx / dist) * f, fy = (dy / dist) * f
      disp[e.source].x -= fx; disp[e.source].y -= fy
      disp[e.target].x += fx; disp[e.target].y += fy
    })

    // Gravity toward center
    nodes.forEach(n => {
      disp[n.id].x -= pos[n.id].x * gravity
      disp[n.id].y -= pos[n.id].y * gravity
    })

    // Apply with temperature cap
    nodes.forEach(n => {
      const d = disp[n.id]
      const mag = Math.max(Math.sqrt(d.x * d.x + d.y * d.y), 0.1)
      const capped = Math.min(mag, temp)
      pos[n.id].x += (d.x / mag) * capped
      pos[n.id].y += (d.y / mag) * capped
    })

    temp *= cooling
  }

  Object.keys(pos).forEach(id => {
    pos[id].x = Math.round(pos[id].x)
    pos[id].y = Math.round(pos[id].y)
  })

  return pos
}
