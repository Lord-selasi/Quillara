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

  if (isLoading || ready.length === 0) {
    return { nodes: [], edges: [], isLoading }
  }

  // Map DOI → uploaded doc id for cross-reference detection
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
        // Direct link between two uploaded papers
        const tgtId = `doc-${matchedDocId}`
        const [from, to] =
          paper.relation === 'reference' ? [srcId, tgtId] : [tgtId, srcId]
        const edgeKey = `${from}→${to}`
        if (!seenEdges.has(edgeKey)) {
          seenEdges.add(edgeKey)
          edges.push({ id: edgeKey, source: from, target: to, relation: paper.relation })
        }
      } else {
        // External paper node
        const extId = `ext-${paper.paper_id}`
        const existing = externalMap.get(extId)
        if (existing) {
          existing.refCount += 1
        } else {
          externalMap.set(extId, {
            id: extId,
            type: 'external',
            label: paper.title,
            authors: paper.authors.slice(0, 2).join(', '),
            year: paper.year,
            citationCount: paper.citation_count,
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

  // Prioritise external nodes referenced by multiple uploaded docs, then by citation count
  const externalNodes = Array.from(externalMap.values())
    .sort((a, b) => b.refCount - a.refCount || (b.citationCount ?? 0) - (a.citationCount ?? 0))
    .slice(0, MAX_EXTERNAL)

  const keptExtIds = new Set(externalNodes.map(n => n.id))
  const filteredEdges = edges.filter(
    e =>
      !e.source.startsWith('ext-') && !e.target.startsWith('ext-')
        ? true
        : keptExtIds.has(e.source) || keptExtIds.has(e.target),
  )

  return {
    nodes: [...uploadedNodes, ...externalNodes],
    edges: filteredEdges,
    isLoading: false,
  }
}

// Compute 2-D positions: uploaded docs in a centre ring, external in an outer ring
export function computeLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
): Record<string, { x: number; y: number }> {
  const uploaded = nodes.filter(n => n.type === 'uploaded')
  const external = nodes.filter(n => n.type === 'external')
  const positions: Record<string, { x: number; y: number }> = {}

  const innerR = Math.max(180, uploaded.length * 100)

  uploaded.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / Math.max(uploaded.length, 1) - Math.PI / 2
    positions[node.id] = {
      x: Math.round(Math.cos(angle) * innerR),
      y: Math.round(Math.sin(angle) * innerR),
    }
  })

  // Group external by primary uploaded connection
  const extToUploaded = new Map<string, string>()
  edges.forEach(e => {
    if (e.source.startsWith('ext-')) extToUploaded.set(e.source, e.target)
    if (e.target.startsWith('ext-')) extToUploaded.set(e.target, e.source)
  })

  const uploadedToExts = new Map<string, string[]>()
  external.forEach(ext => {
    const parent = extToUploaded.get(ext.id)
    if (!parent) return
    if (!uploadedToExts.has(parent)) uploadedToExts.set(parent, [])
    uploadedToExts.get(parent)!.push(ext.id)
  })

  const outerR = innerR * 2.4
  uploaded.forEach(uNode => {
    const exts = uploadedToExts.get(uNode.id) ?? []
    const centre = (2 * Math.PI * uploaded.indexOf(uNode)) / Math.max(uploaded.length, 1) - Math.PI / 2
    const spread = Math.PI / Math.max(uploaded.length, 1)
    exts.forEach((extId, j) => {
      if (positions[extId]) return
      const angle = centre + (exts.length > 1 ? (j / (exts.length - 1) - 0.5) * spread : 0)
      positions[extId] = {
        x: Math.round(Math.cos(angle) * outerR),
        y: Math.round(Math.sin(angle) * outerR),
      }
    })
  })

  return positions
}
