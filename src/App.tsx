import React, { useState, useEffect, useMemo } from 'react'
import {
  CheckCircle2,
  XCircle,
  Trophy,
  Ticket,
  Search,
  Trash2,
  PlusCircle,
  RotateCcw,
} from 'lucide-react'

type Tab = 'check' | 'tickets'
type AddMode = 'single' | 'range' | 'bulk'

interface HistoryEntry {
  id: string
  number: string
  matched: boolean
  note: string
  time: string
}

const STORAGE_KEYS = {
  tickets: 'red_tickets_list_v1',
  history: 'red_tickets_history_v1',
} as const

const MAX_RANGE_SIZE = 5000

const normalizeTicket = (raw: string): string => raw.replace(/\D/g, '')

function expandBulkTickets(raw: string): {
  tickets: string[]
  skippedLargeRanges: number
} {
  const tickets: string[] = []
  let skippedLargeRanges = 0

  // Убираем заголовок вроде "Red tickets" и маркеры списков, делим по строкам
  const lines = raw
    .replace(/red\s*tickets?/gi, ' ')
    .replace(/[•⁃*]/g, ' ')
    .split(/\r?\n/)

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    // Внутри строки могут быть фрагменты через ; или , (например "412321, 412322" или "1034793 - 1034878")
    const parts = line.split(/[;,]+/)

    for (const rawPart of parts) {
      const part = rawPart.trim()
      if (!part) continue

      const rangeMatch = part.match(/^(\d+)\s*[-–—]\s*(\d+)$/)
      if (rangeMatch) {
        const a = parseInt(rangeMatch[1], 10)
        const b = parseInt(rangeMatch[2], 10)
        const start = Math.min(a, b)
        const end = Math.max(a, b)

        if (end - start > MAX_RANGE_SIZE) {
          skippedLargeRanges += 1
          continue
        }

        for (let i = start; i <= end; i += 1) {
          tickets.push(String(i))
        }
        continue
      }

      const nums = part.match(/\d+/g)
      if (nums) {
        tickets.push(...nums)
      }
    }
  }

  return { tickets, skippedLargeRanges }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('check')
  const [myTickets, setMyTickets] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.tickets)
      return saved ? (JSON.parse(saved) as string[]) : []
    } catch {
      return []
    }
  })
  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.history)
      return saved ? (JSON.parse(saved) as HistoryEntry[]) : []
    } catch {
      return []
    }
  })

  // Check tab state
  const [checkInput, setCheckInput] = useState<string>('')
  const [prizeNote, setPrizeNote] = useState<string>('')
  const [lastResult, setLastResult] = useState<HistoryEntry | null>(null)

  // My Tickets tab state
  const [addMode, setAddMode] = useState<AddMode>('single')
  const [singleInput, setSingleInput] = useState<string>('')
  const [rangeStart, setRangeStart] = useState<string>('')
  const [rangeEnd, setRangeEnd] = useState<string>('')
  const [bulkInput, setBulkInput] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [statusMessage, setStatusMessage] = useState<string>('')

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.tickets, JSON.stringify(myTickets))
  }, [myTickets])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history))
  }, [history])

  const ticketSet = useMemo(() => new Set<string>(myTickets), [myTickets])

  const filteredTickets = useMemo(() => {
    const q = normalizeTicket(searchQuery)
    if (!q) return myTickets
    return myTickets.filter((t) => t.includes(q))
  }, [myTickets, searchQuery])

  const showNotice = (msg: string) => {
    setStatusMessage(msg)
    setTimeout(() => setStatusMessage(''), 3500)
  }

  const addUniqueTickets = (rawList: string[], extraNotice?: string) => {
    const cleaned = rawList.map(normalizeTicket).filter(Boolean)
    if (cleaned.length === 0) {
      showNotice(extraNotice || 'Enter at least one valid ticket number.')
      return
    }

    const existing = new Set<string>(myTickets)
    let added = 0
    cleaned.forEach((num) => {
      if (!existing.has(num)) {
        existing.add(num)
        added += 1
      }
    })

    if (added === 0) {
      showNotice(
        extraNotice
          ? `No new tickets added. ${extraNotice}`
          : 'All entered numbers are already saved.',
      )
      return
    }

    const sorted = Array.from(existing).sort((a, b) => Number(a) - Number(b))
    setMyTickets(sorted)
    const baseMsg = `Added ${added} new ticket${added === 1 ? '' : 's'}.`
    showNotice(extraNotice ? `${baseMsg} ${extraNotice}` : baseMsg)
  }

  const handleAddTickets = (e: React.FormEvent) => {
    e.preventDefault()
    if (addMode === 'single') {
      addUniqueTickets([singleInput])
      setSingleInput('')
    } else if (addMode === 'range') {
      const start = parseInt(normalizeTicket(rangeStart), 10)
      const end = parseInt(normalizeTicket(rangeEnd), 10)
      if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
        showNotice('Invalid range. Make sure End >= Start.')
        return
      }
      if (end - start > MAX_RANGE_SIZE) {
        showNotice(
          `Please add up to ${MAX_RANGE_SIZE.toLocaleString()} tickets at a time.`,
        )
        return
      }
      const generated: string[] = []
      for (let i = start; i <= end; i += 1) {
        generated.push(String(i))
      }
      addUniqueTickets(generated)
      setRangeStart('')
      setRangeEnd('')
    } else {
      const { tickets, skippedLargeRanges } = expandBulkTickets(bulkInput)
      const notice =
        skippedLargeRanges > 0
          ? `Skipped ${skippedLargeRanges} range(s) over ${MAX_RANGE_SIZE.toLocaleString()} tickets.`
          : undefined
      addUniqueTickets(tickets, notice)
      setBulkInput('')
    }
  }

  const handleCheckTicket = (e: React.FormEvent) => {
    e.preventDefault()
    const num = normalizeTicket(checkInput)
    if (!num) return

    const entry: HistoryEntry = {
      id: `${Date.now()}-${num}`,
      number: num,
      matched: ticketSet.has(num),
      note: prizeNote.trim(),
      time: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    }

    setLastResult(entry)
    setHistory((prev) => [entry, ...prev])
    setCheckInput('')
    setPrizeNote('')
  }

  const handleDeleteTicket = (num: string) => {
    setMyTickets((prev) => prev.filter((t) => t !== num))
  }

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => prev.filter((h) => h.id !== id))
    if (lastResult?.id === id) setLastResult(null)
  }

  const handleClearTickets = () => {
    if (window.confirm('Remove all saved tickets from this device?')) {
      setMyTickets([])
    }
  }

  const handleClearHistory = () => {
    if (window.confirm('Clear all called numbers from history?')) {
      setHistory([])
      setLastResult(null)
    }
  }

  const [installPrompt, setInstallPrompt] = useState<any>(null)
  const [isInstalled, setIsInstalled] = useState(false)

  const isIos =
    typeof navigator !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent)

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true

    if (standalone) {
      setIsInstalled(true)
      return
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e)
    }

    const onInstalled = () => {
      setIsInstalled(true)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!installPrompt) return
    installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    if (outcome === 'accepted') {
      setInstallPrompt(null)
      setIsInstalled(true)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-red-700 text-white px-4 py-3 shadow-sm flex items-center justify-between">
        <div>
          <h1 className="text-lg font-extrabold leading-tight">Red Tickets</h1>
          <p className="text-xs text-red-100">Nantucket Drawing Tracker</p>
        </div>
        <span className="bg-white/20 text-white text-xs font-bold px-3 py-1 rounded-full">
          {myTickets.length} saved
        </span>
      </header>

      {/* Main content */}
      <main className="flex-1 w-full max-w-md mx-auto p-4 pb-28 flex flex-col">
        {!isInstalled && installPrompt && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="w-full mb-4 bg-red-700 hover:bg-red-800 text-white font-semibold py-2.5 px-4 rounded-xl shadow-sm transition"
          >
            Install App
          </button>
        )}
        {!isInstalled && !installPrompt && isIos && (
          <div className="mb-4 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 shadow-sm">
            To install on iPhone: tap{' '}
            <span className="font-semibold">Share</span> →{' '}
            <span className="font-semibold">Add to Home Screen</span>.
          </div>
        )}
        {activeTab === 'check' && (
          <div className="space-y-4">
            <form
              onSubmit={handleCheckTicket}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
            >
              <label className="block text-xs font-bold tracking-wider text-slate-500 uppercase">
                Called Winning Number
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={checkInput}
                onChange={(e) => setCheckInput(e.target.value)}
                placeholder="e.g. 123456"
                className="w-full border border-slate-300 rounded-xl px-4 py-3 text-2xl font-extrabold text-center focus:outline-none focus:ring-2 focus:ring-red-600"
              />
              <input
                type="text"
                value={prizeNote}
                onChange={(e) => setPrizeNote(e.target.value)}
                placeholder="Optional prize note (e.g. $1,000)"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              <button
                type="submit"
                disabled={!normalizeTicket(checkInput)}
                className="w-full bg-red-700 hover:bg-red-800 disabled:opacity-45 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition"
              >
                <CheckCircle2 className="w-5 h-5" />
                Check Number
              </button>
            </form>

            {lastResult && (
              <div
                className={`rounded-2xl border p-4 flex items-center gap-3 ${
                  lastResult.matched
                    ? 'bg-green-50 border-green-300 text-green-900'
                    : 'bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                {lastResult.matched ? (
                  <Trophy className="w-8 h-8 text-green-600 shrink-0" />
                ) : (
                  <XCircle className="w-8 h-8 text-slate-500 shrink-0" />
                )}
                <div>
                  <div className="font-extrabold text-lg">
                    {lastResult.matched ? 'MATCH FOUND!' : 'No Match'}
                  </div>
                  <div className="text-sm">
                    Ticket #{lastResult.number}
                    {lastResult.note ? ` · ${lastResult.note}` : ''}
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-bold text-sm text-slate-800">
                  Called History ({history.length})
                </h2>
                {history.length > 0 && (
                  <button
                    onClick={handleClearHistory}
                    className="text-xs font-semibold text-red-700 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-8">
                  Enter winning numbers as they are called.
                </p>
              ) : (
                <div className="space-y-2">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3 flex items-center justify-between ${
                        item.matched
                          ? 'bg-green-50 border-green-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-base">
                          #{item.number}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.matched ? 'MATCH' : 'No match'} · {item.time}
                          {item.note ? ` · ${item.note}` : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteHistoryItem(item.id)}
                        className="text-slate-400 hover:text-red-600 p-1"
                        aria-label="Delete history entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'tickets' && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddTickets}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
            >
              <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-xl gap-1">
                {(
                  [
                    { key: 'single', label: 'Single' },
                    { key: 'range', label: 'Range' },
                    { key: 'bulk', label: 'Paste List' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => setAddMode(mode.key)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition ${
                      addMode === mode.key
                        ? 'bg-white text-red-700 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {addMode === 'single' && (
                <input
                  type="text"
                  inputMode="numeric"
                  value={singleInput}
                  onChange={(e) => setSingleInput(e.target.value)}
                  placeholder="Enter ticket number"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              )}

              {addMode === 'range' && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    placeholder="From"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                  <span className="text-slate-400 font-bold">—</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    placeholder="To"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              )}

              {addMode === 'bulk' && (
                <textarea
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  rows={4}
                  placeholder="Paste numbers or ranges, e.g. 1034793 - 1034878, 412321, 433380"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              )}

              <button
                type="submit"
                className="w-full bg-red-700 hover:bg-red-800 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 transition"
              >
                <PlusCircle className="w-5 h-5" />
                Add Tickets
              </button>

              {statusMessage && (
                <p className="text-center text-xs font-semibold text-red-700">
                  {statusMessage}
                </p>
              )}
            </form>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-bold text-sm text-slate-800">
                  Saved Tickets ({myTickets.length})
                </h2>
                {myTickets.length > 0 && (
                  <button
                    onClick={handleClearTickets}
                    className="text-xs font-semibold text-red-700"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <input
                type="text"
                inputMode="numeric"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search your tickets..."
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-red-500"
              />

              {filteredTickets.length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-8">
                  No tickets saved yet.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {filteredTickets.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleDeleteTicket(num)}
                      title="Tap to remove"
                      className="bg-white border border-slate-200 hover:border-red-300 rounded-xl py-2 px-2 text-sm font-bold text-slate-800 flex items-center justify-center gap-1"
                    >
                      <span>#{num}</span>
                    </button>
                  ))}
                </div>
              )}
              {myTickets.length > 0 && (
                <p className="text-center text-[11px] text-slate-400 mt-3">
                  Tap a ticket number to remove it.
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Tab Bar */}
      <div
        className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <nav className="flex">
          <button
            onClick={() => setActiveTab('check')}
            className={`flex-1 py-2.5 flex flex-col items-center gap-0.5 text-xs font-semibold ${
              activeTab === 'check' ? 'text-red-700' : 'text-slate-500'
            }`}
          >
            <Search className="w-5 h-5" />
            Check
          </button>
          <button
            onClick={() => setActiveTab('tickets')}
            className={`flex-1 py-2.5 flex flex-col items-center gap-0.5 text-xs font-semibold ${
              activeTab === 'tickets' ? 'text-red-700' : 'text-slate-500'
            }`}
          >
            <Ticket className="w-5 h-5" />
            My Tickets
          </button>
        </nav>
        <footer className="pb-2 pt-0.5 text-center text-[10px] text-slate-400">
          © {new Date().getFullYear()} Denis Shubin
        </footer>
      </div>
    </div>
  )
}
