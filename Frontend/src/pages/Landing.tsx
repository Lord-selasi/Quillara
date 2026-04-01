import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'

const features = [
  {
    icon: '📄',
    title: 'Upload Documents',
    description: 'Upload PDFs, slides, or notes and we handle the rest.',
  },
  {
    icon: '✨',
    title: 'AI Summaries',
    description: 'Get concise, accurate summaries of any material instantly.',
  },
  {
    icon: '❓',
    title: 'Practice Questions',
    description: 'Auto-generated questions to test your understanding.',
  },
  {
    icon: '📚',
    title: 'Resources',
    description: 'Curated external resources to deepen your knowledge.',
  },
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-white">
      {/* Navbar */}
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

      {/* Hero */}
      <section className="mx-auto max-w-4xl px-4 py-24 text-center sm:px-6 lg:px-8">
        <h1 className="text-5xl font-bold tracking-tight text-gray-900">
          Study smarter,{' '}
          <span className="text-indigo-600">not harder</span>
        </h1>
        <p className="mt-6 text-xl text-gray-500">
          Upload your study material and let AI generate summaries, practice
          questions, and curated resources — in seconds.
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

      {/* Features */}
      <section className="bg-gray-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-bold text-gray-900">
            Everything you need to ace your studies
          </h2>
          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-4 text-3xl">{f.icon}</div>
                <h3 className="font-semibold text-gray-900">{f.title}</h3>
                <p className="mt-2 text-sm text-gray-500">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-200 py-8 text-center text-sm text-gray-400">
        © {new Date().getFullYear()} StudyAid. All rights reserved.
      </footer>
    </div>
  )
}
