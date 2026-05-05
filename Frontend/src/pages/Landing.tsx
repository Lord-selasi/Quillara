import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'

const features = [
  {
    title: 'Upload Thesis Papers',
    description: 'Upload PDF or DOCX thesis papers up to 25 MB. Chapters are extracted automatically.',
    icon: (
      <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
      </svg>
    ),
  },
  {
    title: 'Per-Chapter AI Summaries',
    description: 'Each chapter is summarised individually so you can grasp key contributions at a glance.',
    icon: (
      <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
      </svg>
    ),
  },
  {
    title: 'Chapter Navigation',
    description: 'Step through chapters one by one with previous and next arrows. Never lose your place.',
    icon: (
      <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
      </svg>
    ),
  },
  {
    title: 'Generate Citations',
    description: 'Produce a ready-to-paste citation in APA, MLA, Chicago, Harvard, IEEE, or Vancouver.',
    icon: (
      <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" />
      </svg>
    ),
  },
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-white">
      <nav className="border-b border-gray-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <span className="text-xl font-bold text-indigo-600">StudyAid</span>
            <div className="flex items-center gap-3">
              <Link to="/login">
                <Button variant="secondary">Log in</Button>
              </Link>
              <Link to="/register">
                <Button>Get started</Button>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <section className="mx-auto max-w-4xl px-4 py-24 text-center sm:px-6 lg:px-8">
        <div className="mb-5 inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
          Thesis research, accelerated
        </div>
        <h1 className="text-5xl font-bold tracking-tight text-gray-900">
          Turn any thesis into{' '}
          <span className="text-indigo-600">knowledge, instantly</span>
        </h1>
        <p className="mt-6 text-xl text-gray-500">
          Upload a thesis paper, get AI-powered per-chapter summaries, and generate citations in
          your preferred academic style — ready to drop into your own research.
        </p>
        <div className="mt-10 flex justify-center gap-4">
          <Link to="/register">
            <Button className="px-6 py-3 text-base">Get started for free</Button>
          </Link>
          <Link to="/login">
            <Button variant="secondary" className="px-6 py-3 text-base">
              Log in
            </Button>
          </Link>
        </div>
      </section>

      <section className="bg-gray-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-bold text-gray-900">
            From upload to citation in minutes
          </h2>
          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  {f.icon}
                </div>
                <h3 className="font-semibold text-gray-900">{f.title}</h3>
                <p className="mt-2 text-sm text-gray-500">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-gray-900 text-gray-400">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
            {/* Brand */}
            <div className="col-span-2 md:col-span-1">
              <span className="text-lg font-bold text-white">StudyAid</span>
              <p className="mt-3 text-sm leading-relaxed">
                AI-powered thesis research. Upload, summarise, and cite — in minutes.
              </p>
            </div>

            {/* Product */}
            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Product</p>
              <ul className="space-y-3 text-sm">
                <li><Link to="/register" className="transition hover:text-white">Get started free</Link></li>
                <li><Link to="/login" className="transition hover:text-white">Log in</Link></li>
                <li><a href="#features" className="transition hover:text-white">Features</a></li>
              </ul>
            </div>

            {/* Citation styles */}
            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Citation styles</p>
              <ul className="space-y-3 text-sm">
                {['APA', 'MLA', 'Chicago', 'Harvard', 'IEEE', 'Vancouver'].map((s) => (
                  <li key={s} className="text-gray-500">{s}</li>
                ))}
              </ul>
            </div>

            {/* Support */}
            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Support</p>
              <ul className="space-y-3 text-sm">
                <li>
                  <a href="mailto:support@studyaid.app" className="transition hover:text-white">
                    Contact us
                  </a>
                </li>
                <li><a href="#" className="transition hover:text-white">Privacy policy</a></li>
                <li><a href="#" className="transition hover:text-white">Terms of service</a></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-gray-800 pt-8 sm:flex-row">
            <p className="text-xs">© {new Date().getFullYear()} StudyAid. All rights reserved.</p>
            <p className="text-xs">Built for researchers, by researchers.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
