import { useRef, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LayoutDashboard, FileText, MessageSquare, Network, Settings } from 'lucide-react'

const items = [
  { path: '/dashboard',      icon: LayoutDashboard, label: 'Home' },
  { path: '/uploads',        icon: FileText,        label: 'Papers' },
  { path: '/chat',           icon: MessageSquare,   label: 'Chat' },
  { path: '/citation-graph', icon: Network,         label: 'Network' },
  { path: '/settings',       icon: Settings,        label: 'Settings' },
]

export default function MobileNav() {
  const location = useLocation()
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [indicatorStyle, setIndicatorStyle] = useState({ width: 0, left: 0 })

  const activeIndex = items.findIndex(item => location.pathname.startsWith(item.path))

  useEffect(() => {
    const updateIndicator = () => {
      const btn = btnRefs.current[activeIndex]
      const container = containerRef.current
      if (!btn || !container) return
      const btnRect = btn.getBoundingClientRect()
      const containerRect = container.getBoundingClientRect()
      setIndicatorStyle({ width: btnRect.width, left: btnRect.left - containerRect.left })
    }
    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [activeIndex])

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-sm px-4 sm:hidden">
      <div
        ref={containerRef}
        className="relative flex items-center justify-between bg-white dark:bg-slate-900 shadow-xl rounded-full px-1 py-1 border border-slate-200 dark:border-slate-800"
      >
        {items.map((item, index) => {
          const Icon = item.icon
          const isActive = index === activeIndex
          return (
            <button
              key={item.path}
              ref={el => (btnRefs.current[index] = el)}
              onClick={() => navigate(item.path)}
              className={`relative flex flex-col items-center justify-center flex-1 px-2 py-2 transition-colors ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon size={20} className="z-10 relative" />
              <span className="text-[10px] mt-0.5 z-10 relative">{item.label}</span>
            </button>
          )
        })}

        <motion.div
          animate={indicatorStyle}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="absolute top-1 bottom-1 rounded-full bg-blue-500/10 dark:bg-blue-400/15"
        />
      </div>
    </div>
  )
}
