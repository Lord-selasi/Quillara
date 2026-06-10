import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Upload, Sparkles, BookOpen, Quote, ArrowRight,
  FileText, Zap, MessageSquare, Globe, Brain, Search,
} from 'lucide-react'

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.5, ease: 'easeOut' as const, delay: i * 0.08 },
  }),
}

const chatModes = [
  {
    icon: MessageSquare,
    title: 'Deep Research Chat',
    desc: 'Ask anything about your uploaded papers. Every answer is grounded in your own library — with cited source passages, not hallucinations.',
    accent: 'text-violet-400',
    bg: 'bg-violet-900/20 border-violet-700/30',
  },
  {
    icon: Search,
    title: 'Gap Analysis',
    desc: 'Surface the blind spots. AI scans your literature and highlights unexplored angles, conflicting findings, and open questions worth pursuing.',
    accent: 'text-cyan-400',
    bg: 'bg-cyan-900/20 border-cyan-700/30',
  },
  {
    icon: Brain,
    title: 'AI Research Mentor',
    desc: 'Think out loud with an AI that understands your papers. Refine your methodology, stress-test your argument, and get structured direction.',
    accent: 'text-violet-400',
    bg: 'bg-violet-900/20 border-violet-700/30',
  },
]

const stats = [
  { value: '3', label: 'AI research modes' },
  { value: '6', label: 'Citation styles' },
  { value: '< 2 min', label: 'Processing time' },
  { value: 'Free', label: 'To get started' },
]

const steps = [
  {
    step: '01',
    title: 'Upload or import',
    desc: 'Drop a PDF or DOCX, or paste an arXiv URL, DOI, or any direct paper link. Up to 25 MB.',
    color: 'text-violet-400',
    bg: 'bg-violet-900/30 border-violet-700/40',
  },
  {
    step: '02',
    title: 'AI processes it',
    desc: 'Sections are detected automatically. Each one gets an individual AI summary — methods, results, discussion, and more.',
    color: 'text-cyan-400',
    bg: 'bg-cyan-900/20 border-cyan-700/30',
  },
  {
    step: '03',
    title: 'Chat with your research',
    desc: 'Ask questions, find research gaps, or get mentored — all backed by the papers you\'ve uploaded.',
    color: 'text-violet-400',
    bg: 'bg-violet-900/30 border-violet-700/40',
  },
  {
    step: '04',
    title: 'Cite and write',
    desc: 'Generate a formatted citation in APA, MLA, Chicago, Harvard, IEEE, or Vancouver — one click, ready to paste.',
    color: 'text-cyan-400',
    bg: 'bg-cyan-900/20 border-cyan-700/30',
  },
]

// Lightweight SVG mock of the real citation graph — intentionally not React Flow,
// to keep the Landing chunk lean. Mirrors the product's node/edge styling.
const GRAPH_NODES: Record<string, { cx: number; cy: number; w: number; h: number; type: 'uploaded' | 'external'; label: string; sub?: string }> = {
  u1: { cx: 400, cy: 215, w: 184, h: 54, type: 'uploaded', label: 'Attention Is All You Need', sub: 'Your paper' },
  u2: { cx: 158, cy: 322, w: 126, h: 46, type: 'uploaded', label: 'BERT', sub: 'Your paper' },
  e1: { cx: 132, cy: 92, w: 116, h: 36, type: 'external', label: 'Neural MT' },
  e2: { cx: 648, cy: 96, w: 96, h: 36, type: 'external', label: 'GPT-3' },
  e3: { cx: 690, cy: 300, w: 116, h: 36, type: 'external', label: 'RoBERTa' },
  e4: { cx: 556, cy: 398, w: 96, h: 36, type: 'external', label: 'ELMo' },
  e5: { cx: 322, cy: 412, w: 120, h: 36, type: 'external', label: 'Word2Vec' },
}

const EDGE_COLOR = { reference: '#818cf8', citation: '#34d399', recommendation: '#475569' } as const

const GRAPH_EDGES: { from: keyof typeof GRAPH_NODES; to: keyof typeof GRAPH_NODES; rel: keyof typeof EDGE_COLOR }[] = [
  { from: 'u1', to: 'e1', rel: 'reference' },
  { from: 'u1', to: 'e2', rel: 'citation' },
  { from: 'u1', to: 'e3', rel: 'recommendation' },
  { from: 'u1', to: 'u2', rel: 'reference' },
  { from: 'u1', to: 'e4', rel: 'citation' },
  { from: 'u2', to: 'e5', rel: 'reference' },
]

function CitationGraphPreview() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="relative mx-auto mt-16 max-w-4xl"
    >
      <div className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-tr from-violet-600/20 via-transparent to-cyan-500/20 blur-2xl" aria-hidden />

      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 shadow-2xl backdrop-blur">
        {/* window chrome */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
          <span className="ml-2 text-xs font-medium text-slate-500">Citation Network · quillara.org</span>
        </div>

        {/* graph canvas — always dark to match the real product and guarantee contrast */}
        <div className="relative bg-slate-950">
          <svg viewBox="0 0 800 470" className="block w-full" role="img" aria-label="Citation network visualization">
            {/* edges (rendered first, behind nodes) */}
            {GRAPH_EDGES.map((e, i) => {
              const a = GRAPH_NODES[e.from]
              const b = GRAPH_NODES[e.to]
              return (
                <motion.line
                  key={`${e.from}-${e.to}`}
                  x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy}
                  stroke={EDGE_COLOR[e.rel]}
                  strokeWidth={1.6}
                  strokeDasharray={e.rel === 'recommendation' ? '5 4' : undefined}
                  initial={{ pathLength: 0, opacity: 0 }}
                  whileInView={{ pathLength: 1, opacity: 0.85 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, delay: 0.3 + i * 0.12, ease: 'easeInOut' }}
                />
              )
            })}

            {/* pulse behind the primary uploaded node */}
            <motion.circle
              cx={GRAPH_NODES.u1.cx} cy={GRAPH_NODES.u1.cy}
              fill="#8b5cf6"
              initial={{ r: 30, opacity: 0.35 }}
              animate={{ r: [30, 64, 30], opacity: [0.3, 0, 0.3] }}
              transition={{ duration: 3.5, repeat: Infinity, ease: 'easeOut' }}
            />

            {/* nodes */}
            {Object.entries(GRAPH_NODES).map(([id, n], i) => {
              const isUploaded = n.type === 'uploaded'
              return (
                <motion.g
                  key={id}
                  animate={{ y: [0, i % 2 ? -4 : 4, 0] }}
                  transition={{ duration: 5 + i * 0.6, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <rect
                    x={n.cx - n.w / 2} y={n.cy - n.h / 2} width={n.w} height={n.h}
                    rx={isUploaded ? 11 : 8}
                    fill={isUploaded ? '#0f172a' : 'rgba(30,41,59,0.85)'}
                    stroke={isUploaded ? '#8b5cf6' : '#475569'}
                    strokeWidth={isUploaded ? 2 : 1}
                  />
                  <text
                    x={n.cx} y={isUploaded && n.sub ? n.cy - 3 : n.cy + 4}
                    textAnchor="middle"
                    fill={isUploaded ? '#fff' : '#cbd5e1'}
                    fontSize={isUploaded ? 13 : 11}
                    fontWeight={isUploaded ? 600 : 500}
                  >
                    {n.label}
                  </text>
                  {isUploaded && n.sub && (
                    <text x={n.cx} y={n.cy + 13} textAnchor="middle" fill="#a78bfa" fontSize={9.5}>
                      {n.sub}
                    </text>
                  )}
                </motion.g>
              )
            })}
          </svg>

          {/* legend */}
          <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-[10px] text-slate-400 backdrop-blur">
            <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-[#818cf8]" />References</span>
            <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-[#34d399]" />Citations</span>
            <span className="flex items-center gap-1.5"><span className="h-px w-4 border-t border-dashed border-[#475569]" />Related</span>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-white overflow-x-hidden">

      {/* ── Nav ── */}
      <header className="sticky top-0 z-50 border-b border-slate-200/60 dark:border-slate-800/60 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <span className="font-display text-xl font-bold tracking-tight bg-gradient-to-r from-violet-600 to-cyan-500 dark:from-white dark:to-slate-400 bg-clip-text text-transparent">
            Quillara
          </span>
          <nav className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:text-slate-900 dark:hover:text-white"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:bg-violet-500"
            >
              Get started free
            </Link>
          </nav>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative isolate overflow-hidden px-4 pb-24 pt-28 sm:px-6 lg:px-8">
        <motion.div
          className="pointer-events-none absolute -top-32 left-1/2 h-[500px] w-[500px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[120px]"
          animate={{ scale: [1, 1.12, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
        <motion.div
          className="pointer-events-none absolute right-0 top-0 h-[350px] w-[350px] translate-x-1/3 rounded-full bg-cyan-500/10 blur-[100px]"
          animate={{ scale: [1, 1.2, 1], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
          aria-hidden
        />

        <div className="relative mx-auto max-w-3xl text-center">
          <motion.div
            custom={0} variants={fadeUp} initial="hidden" animate="show"
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300"
          >
            <Zap size={12} />
            AI Research Intelligence Platform
          </motion.div>

          <motion.h1
            custom={1} variants={fadeUp} initial="hidden" animate="show"
            className="font-display text-5xl font-extrabold leading-[1.1] tracking-tight sm:text-6xl lg:text-7xl"
          >
            Research smarter.{' '}
            <span className="bg-gradient-to-r from-violet-400 via-violet-300 to-cyan-400 bg-clip-text text-transparent">
              Write with confidence.
            </span>
          </motion.h1>

          <motion.p
            custom={2} variants={fadeUp} initial="hidden" animate="show"
            className="mt-6 text-lg leading-relaxed text-slate-500 dark:text-slate-400 sm:text-xl"
          >
            Upload any academic paper — or import directly from arXiv, DOI, or a URL. Get AI-powered section summaries,
            chat with your entire research library, surface knowledge gaps, and generate citations in seconds.
          </motion.p>

          <motion.div
            custom={3} variants={fadeUp} initial="hidden" animate="show"
            className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row"
          >
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-violet-900/50 transition hover:bg-violet-500 hover:shadow-violet-800/60"
            >
              Start for free
              <ArrowRight size={16} />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-6 py-3 text-base font-medium text-slate-600 dark:text-slate-300 transition hover:border-slate-400 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white"
            >
              See how it works
            </a>
          </motion.div>
        </div>

        <CitationGraphPreview />
      </section>

      {/* ── Stats bar ── */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
        className="border-y border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 py-10"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <dt className="text-xs font-medium uppercase tracking-widest text-slate-500">{s.label}</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </motion.section>

      {/* ── How it works ── */}
      <section id="how-it-works" className="py-24 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-14 text-center"
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-cyan-400">How it works</p>
            <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">From paper to insight in four steps</h2>
          </motion.div>

          <div className="relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {/* connector lines (desktop) */}
            <div className="absolute left-1/4 right-3/4 top-7 hidden h-px translate-x-full bg-gradient-to-r from-violet-500/40 to-violet-500/10 lg:block" aria-hidden />
            <div className="absolute left-2/4 right-2/4 top-7 hidden h-px translate-x-full bg-gradient-to-r from-violet-500/30 to-violet-500/30 lg:block" aria-hidden />
            <div className="absolute left-3/4 right-1/4 top-7 hidden h-px translate-x-full bg-gradient-to-r from-violet-500/10 to-violet-500/40 lg:block" aria-hidden />

            {steps.map((item, i) => (
              <motion.div
                key={item.step}
                custom={i} variants={fadeUp} initial="hidden"
                whileInView="show" viewport={{ once: true }}
                className="flex flex-col items-center text-center"
              >
                <div className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border ${item.bg}`}>
                  <span className={`font-display text-lg font-bold ${item.color}`}>{item.step}</span>
                </div>
                <h3 className="mb-2 font-display text-base font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Research Chat Feature Spotlight ── */}
      <section id="features" className="py-8 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-14 text-center"
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-violet-400">Research Chat</p>
            <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              Your library. Your AI. Three ways to go deeper.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-500 dark:text-slate-400">
              Most tools summarise. Quillara lets you have a conversation with your research — and think alongside it.
            </p>
          </motion.div>

          <div className="grid gap-4 sm:grid-cols-3">
            {chatModes.map((m, i) => (
              <motion.div
                key={m.title}
                custom={i} variants={fadeUp} initial="hidden"
                whileInView="show" viewport={{ once: true }}
                className={`group rounded-2xl border p-8 transition-all duration-300 hover:-translate-y-1 ${m.bg}`}
              >
                <div className={`mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100/60 dark:bg-slate-900/60 ${m.accent}`}>
                  <m.icon size={22} />
                </div>
                <h3 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">{m.title}</h3>
                <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{m.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Feature Bento Grid ── */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5 }}
            className="mb-14 text-center"
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-violet-400">Everything you need</p>
            <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Built for serious researchers</h2>
          </motion.div>

          <div className="grid gap-4 lg:grid-cols-3">

            {/* Wide card — Smart Import */}
            <motion.div
              custom={0} variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true }}
              className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/40 hover:shadow-cyan-500/10 hover:shadow-2xl lg:col-span-2"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-cyan-400">
                <Globe size={22} />
              </div>
              <h3 className="mb-2 font-display text-lg font-semibold text-slate-900 dark:text-white">Import from anywhere</h3>
              <p className="max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                No PDF? No problem. Paste an arXiv abstract URL, a DOI, or any direct paper link —
                Quillara fetches the PDF, processes it, and adds it to your library automatically.
                Spend time reading, not downloading.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {['arXiv', 'DOI', 'Direct PDF URL', 'DOCX', 'TXT'].map((tag) => (
                  <span key={tag} className="rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tag}
                  </span>
                ))}
              </div>
            </motion.div>

            {/* Narrow card — Section Summaries */}
            <motion.div
              custom={1} variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true }}
              className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:border-violet-500/40 hover:shadow-violet-500/10 hover:shadow-2xl"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-violet-400">
                <Sparkles size={22} />
              </div>
              <h3 className="mb-2 font-display text-base font-semibold text-slate-900 dark:text-white">Per-section AI summaries</h3>
              <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Every section summarised individually — introduction, methods, results, discussion.
                Grasp the contribution of any paper without reading cover to cover.
              </p>
            </motion.div>

            {/* Row 2: 3 equal cards */}
            <motion.div
              custom={2} variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true }}
              className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/40 hover:shadow-cyan-500/10 hover:shadow-2xl"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-cyan-400">
                <Quote size={22} />
              </div>
              <h3 className="mb-2 font-display text-base font-semibold text-slate-900 dark:text-white">Instant citations</h3>
              <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                One click. Six styles. APA 7th, MLA 9th, Chicago 17th, Harvard, IEEE, or Vancouver —
                metadata extracted automatically, ready to paste.
              </p>
            </motion.div>

            <motion.div
              custom={3} variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true }}
              className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:border-violet-500/40 hover:shadow-violet-500/10 hover:shadow-2xl"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-violet-400">
                <BookOpen size={22} />
              </div>
              <h3 className="mb-2 font-display text-base font-semibold text-slate-900 dark:text-white">Chapter navigation</h3>
              <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Step through sections one by one with prev / next controls. Each section labelled with
                its original heading so you never lose your place.
              </p>
            </motion.div>

            <motion.div
              custom={4} variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true }}
              className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/40 hover:shadow-cyan-500/10 hover:shadow-2xl"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-cyan-400">
                <Upload size={22} />
              </div>
              <h3 className="mb-2 font-display text-base font-semibold text-slate-900 dark:text-white">Tiered paper library</h3>
              <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Build a personal research library. Free tier holds 5 papers; premium expands to 50.
                Deduplication prevents re-processing the same paper twice.
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── CTA banner ── */}
      <motion.section
        initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }} transition={{ duration: 0.55 }}
        className="mx-4 mb-24 overflow-hidden rounded-3xl bg-gradient-to-br from-violet-900/80 via-violet-800/60 to-slate-900 sm:mx-6 lg:mx-auto lg:max-w-5xl"
      >
        <div className="relative px-8 py-16 text-center sm:px-12">
          <motion.div
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl"
            aria-hidden
          />
          <FileText size={36} className="mx-auto mb-4 text-violet-300" />
          <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Stop skimming. Start understanding.
          </h2>
          <p className="mt-3 max-w-xl mx-auto text-slate-300">
            Join researchers who use Quillara to move from a pile of papers to a clear, citable argument —
            faster than any other workflow.
          </p>
          <Link
            to="/register"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-slate-100"
          >
            Create a free account
            <ArrowRight size={15} />
          </Link>
          <p className="mt-4 text-xs text-slate-500">No credit card required. Free to get started.</p>
        </div>
      </motion.section>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
            <div className="col-span-2 md:col-span-1">
              <span className="font-display text-lg font-bold text-slate-900 dark:text-white">Quillara</span>
              <p className="mt-3 text-sm leading-relaxed text-slate-500">
                AI Research Intelligence. Upload, understand, chat, and cite — all in one place.
              </p>
            </div>

            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-600">Product</p>
              <ul className="space-y-3 text-sm text-slate-500 dark:text-slate-400">
                <li><Link to="/register" className="transition hover:text-slate-900 dark:hover:text-white">Get started free</Link></li>
                <li><Link to="/login" className="transition hover:text-slate-900 dark:hover:text-white">Log in</Link></li>
                <li><a href="#features" className="transition hover:text-slate-900 dark:hover:text-white">Features</a></li>
                <li><a href="#how-it-works" className="transition hover:text-slate-900 dark:hover:text-white">How it works</a></li>
              </ul>
            </div>

            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-600">Citation styles</p>
              <ul className="space-y-3 text-sm text-slate-500">
                {['APA 7th', 'MLA 9th', 'Chicago 17th', 'Harvard', 'IEEE', 'Vancouver'].map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>

            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-600">Support</p>
              <ul className="space-y-3 text-sm text-slate-500 dark:text-slate-400">
                <li>
                  <a href="mailto:support@quillara.org" className="transition hover:text-slate-900 dark:hover:text-white">Contact us</a>
                </li>
                <li><a href="#" className="transition hover:text-slate-900 dark:hover:text-white">Privacy policy</a></li>
                <li><a href="#" className="transition hover:text-slate-900 dark:hover:text-white">Terms of service</a></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 pt-8 text-xs text-slate-400 dark:text-slate-600 sm:flex-row">
            <p>© {new Date().getFullYear()} Quillara. All rights reserved.</p>
            <p>Built for researchers, by researchers.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
