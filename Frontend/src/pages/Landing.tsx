import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Upload, Sparkles, BookOpen, Quote, ArrowRight, FileText, Zap } from 'lucide-react'

const features = [
  {
    icon: Upload,
    title: 'Upload any paper',
    description: 'PDF or DOCX up to 25 MB. Chapters and sections are detected automatically across thesis, journal, and conference formats.',
    accent: 'text-violet-400',
    border: 'group-hover:border-violet-500/50',
    glow: 'group-hover:shadow-violet-500/10',
  },
  {
    icon: Sparkles,
    title: 'Per-section AI summaries',
    description: 'Every section is summarised individually — methods, results, discussion — so you grasp key contributions without reading cover to cover.',
    accent: 'text-cyan-400',
    border: 'group-hover:border-cyan-500/50',
    glow: 'group-hover:shadow-cyan-500/10',
  },
  {
    icon: BookOpen,
    title: 'Chapter navigation',
    description: 'Step through chapters one by one. Each section is labelled with its original heading so you never lose your place in the paper.',
    accent: 'text-violet-400',
    border: 'group-hover:border-violet-500/50',
    glow: 'group-hover:shadow-violet-500/10',
  },
  {
    icon: Quote,
    title: 'Instant citations',
    description: 'Generate a ready-to-paste citation in APA 7th, MLA 9th, Chicago 17th, Harvard, IEEE, or Vancouver — pulled from extracted metadata.',
    accent: 'text-cyan-400',
    border: 'group-hover:border-cyan-500/50',
    glow: 'group-hover:shadow-cyan-500/10',
  },
]

const stats = [
  { value: '6', label: 'Citation styles' },
  { value: '<2 min', label: 'Average processing time' },
  { value: 'PDF + DOCX', label: 'Supported formats' },
  { value: 'Free', label: 'To get started' },
]

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: 'easeOut' as const, delay: i * 0.08 },
  }),
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-slate-950 text-white overflow-x-hidden">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-50 border-b border-slate-800/60 bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <span className="font-display text-xl font-bold tracking-tight bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
            StudyAid
          </span>
          <nav className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition hover:text-white"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:bg-violet-500"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative isolate overflow-hidden px-4 pb-24 pt-28 sm:px-6 lg:px-8">
        {/* Background orbs */}
        <motion.div
          className="animate-float pointer-events-none absolute -top-32 left-1/2 h-[500px] w-[500px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[120px]"
          aria-hidden
        />
        <motion.div
          className="pointer-events-none absolute right-0 top-0 h-[350px] w-[350px] translate-x-1/3 rounded-full bg-cyan-500/10 blur-[100px]"
          aria-hidden
        />
        {/* Grid overlay */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
          aria-hidden
        />

        <div className="relative mx-auto max-w-3xl text-center">
          <motion.div
            custom={0}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300"
          >
            <Zap size={12} />
            AI-powered academic research
          </motion.div>

          <motion.h1
            custom={1}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="font-display text-5xl font-extrabold leading-[1.1] tracking-tight sm:text-6xl lg:text-7xl"
          >
            Turn any thesis into{' '}
            <span className="bg-gradient-to-r from-violet-400 via-violet-300 to-cyan-400 bg-clip-text text-transparent">
              knowledge, instantly
            </span>
          </motion.h1>

          <motion.p
            custom={2}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="mt-6 text-lg leading-relaxed text-slate-400 sm:text-xl"
          >
            Upload a thesis or journal paper, get AI-powered per-section summaries, and generate
            citations in your preferred academic style — ready to drop into your own research.
          </motion.p>

          <motion.div
            custom={3}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row"
          >
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-violet-900/50 transition hover:bg-violet-500 hover:shadow-violet-800/60"
            >
              Get started for free
              <ArrowRight size={16} />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-6 py-3 text-base font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              Log in
            </Link>
          </motion.div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="mb-14 text-center"
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-cyan-400">
              How it works
            </p>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              Three steps to insight
            </h2>
          </motion.div>

          <div className="relative grid gap-8 sm:grid-cols-3">
            {/* connector lines (desktop) */}
            <div className="absolute left-1/3 right-1/3 top-7 hidden h-px bg-gradient-to-r from-violet-500/0 via-violet-500/40 to-violet-500/0 sm:block" aria-hidden />
            <div className="absolute left-2/3 right-0 top-7 hidden h-px bg-gradient-to-r from-violet-500/40 via-violet-500/40 to-violet-500/0 sm:block" aria-hidden />

            {[
              {
                step: '01',
                title: 'Upload your paper',
                desc: 'Drop a PDF or DOCX — up to 25 MB. Thesis, journal, or conference format.',
                color: 'text-violet-400',
                bg: 'bg-violet-900/30 border-violet-700/40',
              },
              {
                step: '02',
                title: 'AI processes it',
                desc: 'Sections are detected automatically. Each one is summarised by Claude.',
                color: 'text-cyan-400',
                bg: 'bg-cyan-900/20 border-cyan-700/30',
              },
              {
                step: '03',
                title: 'Read and cite',
                desc: 'Navigate section summaries and generate a formatted citation in 6 styles.',
                color: 'text-violet-400',
                bg: 'bg-violet-900/30 border-violet-700/40',
              },
            ].map((item, i) => (
              <motion.div
                key={item.step}
                custom={i}
                variants={fadeUp}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                className="flex flex-col items-center text-center"
              >
                <div className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border ${item.bg}`}>
                  <span className={`font-display text-lg font-bold ${item.color}`}>{item.step}</span>
                </div>
                <h3 className="mb-2 font-display text-base font-semibold text-white">{item.title}</h3>
                <p className="text-sm leading-relaxed text-slate-400">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Stats bar ── */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
        className="border-y border-slate-800 bg-slate-900/50 py-10"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <dt className="text-xs font-medium uppercase tracking-widest text-slate-500">
                  {s.label}
                </dt>
                <dd className="mt-1 font-display text-2xl font-bold text-white">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </motion.section>

      {/* ── Features ── */}
      <section id="features" className="py-24 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="mb-14 text-center"
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-violet-400">
              Everything you need
            </p>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              From upload to citation in minutes
            </h2>
          </motion.div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                custom={i}
                variants={fadeUp}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                className={`group relative rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl transition-all duration-300 hover:-translate-y-1 ${f.glow} hover:shadow-2xl ${f.border}`}
              >
                <div className={`mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 ${f.accent}`}>
                  <f.icon size={20} />
                </div>
                <h3 className="mb-2 font-display text-base font-semibold text-white">{f.title}</h3>
                <p className="text-sm leading-relaxed text-slate-400">{f.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA banner ── */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.55 }}
        className="mx-4 mb-24 overflow-hidden rounded-3xl bg-gradient-to-br from-violet-900/80 via-violet-800/60 to-slate-900 sm:mx-6 lg:mx-auto lg:max-w-5xl"
      >
        <div className="relative px-8 py-16 text-center sm:px-12">
          <motion.div
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl"
            aria-hidden
          />
          <FileText size={36} className="mx-auto mb-4 text-violet-300" />
          <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Start researching smarter
          </h2>
          <p className="mt-3 text-slate-300">
            Free to use. No credit card required. Upload your first paper in seconds.
          </p>
          <Link
            to="/register"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-slate-100"
          >
            Create a free account
            <ArrowRight size={15} />
          </Link>
        </div>
      </motion.section>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-800 bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
            <div className="col-span-2 md:col-span-1">
              <span className="font-display text-lg font-bold text-white">StudyAid</span>
              <p className="mt-3 text-sm leading-relaxed text-slate-500">
                AI-powered thesis research. Upload, summarise, and cite — in minutes.
              </p>
            </div>

            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-600">
                Product
              </p>
              <ul className="space-y-3 text-sm text-slate-400">
                <li>
                  <Link to="/register" className="transition hover:text-white">
                    Get started free
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition hover:text-white">
                    Log in
                  </Link>
                </li>
                <li>
                  <a href="#features" className="transition hover:text-white">
                    Features
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-600">
                Citation styles
              </p>
              <ul className="space-y-3 text-sm text-slate-500">
                {['APA 7th', 'MLA 9th', 'Chicago 17th', 'Harvard', 'IEEE', 'Vancouver'].map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>

            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-600">
                Support
              </p>
              <ul className="space-y-3 text-sm text-slate-400">
                <li>
                  <a href="mailto:support@studyaid.app" className="transition hover:text-white">
                    Contact us
                  </a>
                </li>
                <li>
                  <a href="#" className="transition hover:text-white">
                    Privacy policy
                  </a>
                </li>
                <li>
                  <a href="#" className="transition hover:text-white">
                    Terms of service
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-slate-800 pt-8 text-xs text-slate-600 sm:flex-row">
            <p>© {new Date().getFullYear()} StudyAid. All rights reserved.</p>
            <p>Built for researchers, by researchers.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
