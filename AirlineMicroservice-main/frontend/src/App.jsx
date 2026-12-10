import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  Mail,
  Phone,
  Plane,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'

const API_BASE = 'http://localhost:9090'
const TOKEN_KEY = 'airline_jwt_token'
const USER_KEY = 'airline_user'

function toIsoSeconds(localDateTime) {
  if (!localDateTime) return ''
  return localDateTime.length === 16 ? `${localDateTime}:00` : localDateTime
}

function defaultFutureDateTime(hoursAhead) {
  const d = new Date(Date.now() + hoursAhead * 3600 * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function parseResponseBody(response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

function extractErrorMessage(data, fallback) {
  if (!data) return fallback
  if (typeof data === 'string') return data
  if (data.message) return data.message
  if (data.error) return data.error
  if (typeof data === 'object') {
    const entries = Object.entries(data)
    if (entries.length > 0) {
      return entries.map(([k, v]) => `${k}: ${v}`).join(' • ')
    }
  }
  return fallback
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '')
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_KEY)
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  // Auth form state
  const [authMode, setAuthMode] = useState('signin') // 'signin' | 'signup'
  const [authForm, setAuthForm] = useState({
    username: '',
    email: '',
    password: '',
    isAdmin: false,
  })
  const [authLoading, setAuthLoading] = useState(false)
  const [authFeedback, setAuthFeedback] = useState(null)

  // Flights state
  const [flights, setFlights] = useState([])
  const [flightsLoading, setFlightsLoading] = useState(false)
  const [flightsError, setFlightsError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // Admin Add Flight state
  const [showAddFlight, setShowAddFlight] = useState(false)
  const [flightForm, setFlightForm] = useState({
    flightNumber: '',
    airline: '',
    source: '',
    destination: '',
    departureTime: defaultFutureDateTime(26),
    arrivalTime: defaultFutureDateTime(29),
    price: '4500',
    totalSeats: '60',
    availableSeats: '60',
  })
  const [addFlightLoading, setAddFlightLoading] = useState(false)
  const [addFlightFeedback, setAddFlightFeedback] = useState(null)

  // Booking modal/panel state
  const [selectedFlight, setSelectedFlight] = useState(null)
  const [bookingForm, setBookingForm] = useState({
    bookingOwnerEmail: '',
    contactEmail: '',
    contactPhone: '',
    passengers: [{ firstName: '', lastName: '', age: '24', gender: 'Male' }],
  })
  const [bookingLoading, setBookingLoading] = useState(false)
  const [bookingError, setBookingError] = useState('')
  const [eTicket, setETicket] = useState(null)

  const isAdmin = useMemo(() => {
    const roles = user?.roles || []
    return roles.includes('ROLE_ADMIN')
  }, [user])

  const fetchFlights = useCallback(async () => {
    if (!token) return
    setFlightsLoading(true)
    setFlightsError('')
    try {
      const res = await fetch(`${API_BASE}/api/flight`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      const data = await parseResponseBody(res)
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Session expired or unauthorized. Please sign in again.')
        }
        throw new Error(extractErrorMessage(data, `Failed to load flights (${res.status})`))
      }
      setFlights(Array.isArray(data) ? data : [])
    } catch (err) {
      setFlightsError(err.message || 'Could not reach API Gateway at http://localhost:9090')
    } finally {
      setFlightsLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (!token) return
    let cancelled = false

    const loadFlights = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/flight`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await parseResponseBody(res)
        if (cancelled) return
        if (!res.ok) {
          throw new Error(
            res.status === 401
              ? 'Session expired or unauthorized. Please sign in again.'
              : extractErrorMessage(data, `Failed to load flights (${res.status})`)
          )
        }
        setFlightsError('')
        setFlights(Array.isArray(data) ? data : [])
      } catch (err) {
        if (!cancelled) {
          setFlightsError(err.message || 'Could not reach API Gateway at http://localhost:9090')
        }
      }
    }

    loadFlights()
    return () => {
      cancelled = true
    }
  }, [token])

  const handleSignOut = () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken('')
    setUser(null)
    setFlights([])
    setSelectedFlight(null)
    setETicket(null)
    setAuthFeedback(null)
  }

  const handleAuthSubmit = async (e) => {
    e.preventDefault()
    setAuthLoading(true)
    setAuthFeedback(null)

    try {
      if (authMode === 'signup') {
        const res = await fetch(`${API_BASE}/api/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: authForm.username.trim(),
            email: authForm.email.trim(),
            password: authForm.password,
            roles: authForm.isAdmin ? ['admin'] : ['user'],
          }),
        })
        const data = await parseResponseBody(res)
        if (!res.ok) {
          throw new Error(extractErrorMessage(data, 'Sign up failed'))
        }
        setAuthFeedback({
          type: 'success',
          text: data?.message || 'Account created! You can now sign in.',
        })
        setAuthMode('signin')
      } else {
        const res = await fetch(`${API_BASE}/api/auth/signin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: authForm.username.trim(),
            password: authForm.password,
          }),
        })
        const data = await parseResponseBody(res)
        if (!res.ok) {
          throw new Error(extractErrorMessage(data, 'Invalid username or password'))
        }
        if (!data?.token) {
          throw new Error('Authentication succeeded but no JWT token was returned.')
        }
        const userInfo = {
          id: data.id,
          username: data.username,
          email: data.email,
          roles: data.roles || [],
        }
        localStorage.setItem(TOKEN_KEY, data.token)
        localStorage.setItem(USER_KEY, JSON.stringify(userInfo))
        setToken(data.token)
        setUser(userInfo)
        setAuthFeedback(null)
      }
    } catch (err) {
      setAuthFeedback({ type: 'error', text: err.message })
    } finally {
      setAuthLoading(false)
    }
  }

  const handleAddFlight = async (e) => {
    e.preventDefault()
    setAddFlightLoading(true)
    setAddFlightFeedback(null)

    try {
      const totalSeatsNum = Number(flightForm.totalSeats)
      const availableSeatsNum =
        flightForm.availableSeats === '' ? totalSeatsNum : Number(flightForm.availableSeats)

      const payload = {
        flightNumber: flightForm.flightNumber.trim().toUpperCase(),
        airline: flightForm.airline.trim(),
        source: flightForm.source.trim().toUpperCase(),
        destination: flightForm.destination.trim().toUpperCase(),
        departureTime: toIsoSeconds(flightForm.departureTime),
        arrivalTime: toIsoSeconds(flightForm.arrivalTime),
        price: Number(flightForm.price),
        totalSeats: totalSeatsNum,
        availableSeats: availableSeatsNum,
      }

      const res = await fetch(`${API_BASE}/api/flight`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      const data = await parseResponseBody(res)
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, `Could not create flight (${res.status})`))
      }

      setAddFlightFeedback({
        type: 'success',
        text: `Flight ${payload.flightNumber} (${payload.source} → ${payload.destination}) added!`,
      })
      setFlightForm({
        flightNumber: '',
        airline: '',
        source: '',
        destination: '',
        departureTime: defaultFutureDateTime(26),
        arrivalTime: defaultFutureDateTime(29),
        price: '4500',
        totalSeats: '60',
        availableSeats: '60',
      })
      await fetchFlights()
    } catch (err) {
      setAddFlightFeedback({ type: 'error', text: err.message })
    } finally {
      setAddFlightLoading(false)
    }
  }

  const openBookingForm = (flight) => {
    setSelectedFlight(flight)
    setBookingError('')
    setETicket(null)
    setBookingForm((prev) => ({
      ...prev,
      bookingOwnerEmail: prev.bookingOwnerEmail || user?.email || '',
      contactEmail: prev.contactEmail || user?.email || '',
    }))
  }

  const updatePassenger = (idx, field, value) => {
    setBookingForm((prev) => ({
      ...prev,
      passengers: prev.passengers.map((p, i) => (i === idx ? { ...p, [field]: value } : p)),
    }))
  }

  const addPassengerRow = () => {
    setBookingForm((prev) => ({
      ...prev,
      passengers: [...prev.passengers, { firstName: '', lastName: '', age: '25', gender: 'Male' }],
    }))
  }

  const removePassengerRow = (idx) => {
    setBookingForm((prev) => ({
      ...prev,
      passengers: prev.passengers.filter((_, i) => i !== idx),
    }))
  }

  const handleCreateBooking = async (e) => {
    e.preventDefault()
    if (!selectedFlight) return
    setBookingLoading(true)
    setBookingError('')

    try {
      const payload = {
        flightNumber: selectedFlight.flightNumber,
        ticketPrice: Number(selectedFlight.price || 0),
        airline: selectedFlight.airline,
        source: selectedFlight.source,
        destination: selectedFlight.destination,
        departureTime: selectedFlight.departureTime,
        bookingOwnerEmail: bookingForm.bookingOwnerEmail.trim(),
        contactEmail: bookingForm.contactEmail.trim(),
        contactPhone: bookingForm.contactPhone.trim(),
        passengers: bookingForm.passengers.map((p) => ({
          firstName: p.firstName.trim(),
          lastName: p.lastName.trim(),
          age: Number(p.age),
          gender: p.gender,
        })),
      }

      const res = await fetch(`${API_BASE}/api/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      const data = await parseResponseBody(res)
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, `Booking failed (${res.status})`))
      }

      setETicket(data)
      setSelectedFlight(null)
      await fetchFlights()
      // Follow-up refresh so async Kafka seat decrement in flight-service reflects live
      setTimeout(() => {
        fetchFlights()
      }, 1200)
    } catch (err) {
      setBookingError(err.message)
    } finally {
      setBookingLoading(false)
    }
  }

  const filteredFlights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return flights
    return flights.filter(
      (f) =>
        f.flightNumber?.toLowerCase().includes(q) ||
        f.airline?.toLowerCase().includes(q) ||
        f.source?.toLowerCase().includes(q) ||
        f.destination?.toLowerCase().includes(q)
    )
  }, [flights, searchQuery])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Plane className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">SkyWing Portal</h1>
              <p className="text-xs text-slate-500">Microservices Flight &amp; Booking Engine</p>
            </div>
          </div>

          {token && user ? (
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm sm:flex">
                <span className="font-medium text-slate-800">{user.username}</span>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    <Shield className="h-3 w-3" /> Admin
                  </span>
                ) : (
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                    Traveler
                  </span>
                )}
              </div>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Gateway: localhost:9090
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {!token ? (
          /* Auth View */
          <div className="mx-auto max-w-md">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="mb-6 text-center">
                <h2 className="text-2xl font-bold text-slate-900">
                  {authMode === 'signin' ? 'Welcome Back' : 'Create Account'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {authMode === 'signin'
                    ? 'Sign in with your JWT credentials to browse & book flights.'
                    : 'Register as a traveler or toggle Admin access to manage flights.'}
                </p>
              </div>

              <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin')
                    setAuthFeedback(null)
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition cursor-pointer ${
                    authMode === 'signin'
                      ? 'bg-white text-indigo-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="h-4 w-4" /> Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup')
                    setAuthFeedback(null)
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-white text-indigo-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="h-4 w-4" /> Sign Up
                </button>
              </div>

              {authFeedback && (
                <div
                  className={`mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                    authFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {authFeedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <span>{authFeedback.text}</span>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={20}
                    value={authForm.username}
                    onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                    placeholder="e.g. aadi_admin"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                </div>

                {authMode === 'signup' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={50}
                      value={authForm.email}
                      onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={40}
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                </div>

                {authMode === 'signup' && (
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
                      <Shield className="h-4 w-4 text-amber-600" />
                      Register as Admin (<code className="text-xs text-slate-500">ROLE_ADMIN</code>)
                    </span>
                    <input
                      type="checkbox"
                      checked={authForm.isAdmin}
                      onChange={(e) => setAuthForm({ ...authForm, isAdmin: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {authLoading
                    ? 'Please wait...'
                    : authMode === 'signin'
                      ? 'Sign In & Enter Portal'
                      : 'Create Account'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Authenticated Portal */
          <div className="space-y-8">
            {/* E-Ticket Confirmation Banner */}
            {eTicket && (
              <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
                <div className="flex items-center justify-between bg-emerald-600 px-6 py-4 text-white">
                  <div className="flex items-center gap-2.5">
                    <Ticket className="h-5 w-5" />
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-emerald-100">
                        Booking Confirmed • E-Ticket
                      </p>
                      <h3 className="text-lg font-bold tracking-wide">PNR: {eTicket.pnr}</h3>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                      {eTicket.status || 'CONFIRMED'}
                    </span>
                    <button
                      onClick={() => setETicket(null)}
                      className="rounded-lg p-1 text-emerald-100 transition hover:bg-white/15 hover:text-white cursor-pointer"
                      aria-label="Close E-Ticket"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-6 p-6 md:grid-cols-3">
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-400">Flight &amp; Route</p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {eTicket.flightNumber} • {eTicket.source || '—'} → {eTicket.destination || '—'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Booked: {formatDateTime(eTicket.bookingDate)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-400">Contact &amp; Total</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-700">
                      <Mail className="h-3.5 w-3.5 text-slate-400" /> {eTicket.contactEmail}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-slate-400" /> {eTicket.contactPhone}
                    </p>
                    <p className="mt-1.5 text-sm font-bold text-emerald-700">
                      Total Paid: ₹{Number(eTicket.totalPrice || 0).toLocaleString()}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-400">
                      Passengers ({eTicket.passengers?.length || 0})
                    </p>
                    <ul className="mt-1 space-y-1">
                      {(eTicket.passengers || []).map((p, i) => (
                        <li key={i} className="text-sm text-slate-700">
                          {p.firstName} {p.lastName}{' '}
                          <span className="text-xs text-slate-500">
                            ({p.age} yrs, {p.gender})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            )}

            {/* Admin Controls & Search Bar */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Live Flights Dashboard</h2>
                <p className="text-sm text-slate-500">
                  Real-time seat inventory synchronized via Kafka &amp; Eureka
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter DEL, BLR, AI-203..."
                    className="rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                </div>

                <button
                  onClick={fetchFlights}
                  disabled={flightsLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-4 w-4 ${flightsLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>

                {isAdmin && (
                  <button
                    onClick={() => {
                      setShowAddFlight((v) => !v)
                      setAddFlightFeedback(null)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    {showAddFlight ? 'Close Add Flight' : 'Add Flight'}
                  </button>
                )}
              </div>
            </div>

            {/* Admin Add Flight Form */}
            {isAdmin && showAddFlight && (
              <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="h-5 w-5 text-indigo-600" />
                    <h3 className="text-lg font-bold text-slate-900">Admin: Add New Flight</h3>
                  </div>
                  <span className="text-xs text-slate-500">
                    Flight Number format: <code className="font-mono">XX-123</code> or{' '}
                    <code className="font-mono">XX-1234</code>
                  </span>
                </div>

                {addFlightFeedback && (
                  <div
                    className={`mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                      addFlightFeedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    {addFlightFeedback.type === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{addFlightFeedback.text}</span>
                  </div>
                )}

                <form onSubmit={handleAddFlight} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Flight Number
                    </label>
                    <input
                      type="text"
                      required
                      pattern="^[A-Za-z]{2}-\d{3,4}$"
                      title="Format: 2 letters, hyphen, 3-4 digits (e.g. AI-203)"
                      value={flightForm.flightNumber}
                      onChange={(e) =>
                        setFlightForm({ ...flightForm, flightNumber: e.target.value })
                      }
                      placeholder="AI-203"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Airline</label>
                    <input
                      type="text"
                      required
                      value={flightForm.airline}
                      onChange={(e) => setFlightForm({ ...flightForm, airline: e.target.value })}
                      placeholder="Air India"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Source
                      </label>
                      <input
                        type="text"
                        required
                        value={flightForm.source}
                        onChange={(e) => setFlightForm({ ...flightForm, source: e.target.value })}
                        placeholder="DEL"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Destination
                      </label>
                      <input
                        type="text"
                        required
                        value={flightForm.destination}
                        onChange={(e) =>
                          setFlightForm({ ...flightForm, destination: e.target.value })
                        }
                        placeholder="BLR"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Departure Time (Future)
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={flightForm.departureTime}
                      onChange={(e) =>
                        setFlightForm({ ...flightForm, departureTime: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Arrival Time
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={flightForm.arrivalTime}
                      onChange={(e) =>
                        setFlightForm({ ...flightForm, arrivalTime: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Price (₹)
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        step="0.01"
                        value={flightForm.price}
                        onChange={(e) => setFlightForm({ ...flightForm, price: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Total Seats
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={flightForm.totalSeats}
                        onChange={(e) =>
                          setFlightForm({
                            ...flightForm,
                            totalSeats: e.target.value,
                            availableSeats: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Avail. Seats
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={flightForm.availableSeats}
                        onChange={(e) =>
                          setFlightForm({ ...flightForm, availableSeats: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end sm:col-span-2 lg:col-span-3">
                    <button
                      type="submit"
                      disabled={addFlightLoading}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      {addFlightLoading ? 'Publishing Flight...' : 'Publish Flight'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Flights Error */}
            {flightsError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{flightsError}</span>
              </div>
            )}

            {/* Ticket Booking Panel */}
            {selectedFlight && (
              <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-md">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                      Book Ticket
                    </p>
                    <h3 className="text-xl font-bold text-slate-900">
                      {selectedFlight.airline} ({selectedFlight.flightNumber}) —{' '}
                      {selectedFlight.source} → {selectedFlight.destination}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Departure: {formatDateTime(selectedFlight.departureTime)} •{' '}
                      {selectedFlight.availableSeats} seats left • ₹
                      {Number(selectedFlight.price || 0).toLocaleString()} / passenger
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedFlight(null)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {bookingError && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{bookingError}</span>
                  </div>
                )}

                <form onSubmit={handleCreateBooking} className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Booking Owner Email
                      </label>
                      <input
                        type="email"
                        required
                        value={bookingForm.bookingOwnerEmail}
                        onChange={(e) =>
                          setBookingForm({ ...bookingForm, bookingOwnerEmail: e.target.value })
                        }
                        placeholder="owner@example.com"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Contact Email (for E-Ticket)
                      </label>
                      <input
                        type="email"
                        required
                        value={bookingForm.contactEmail}
                        onChange={(e) =>
                          setBookingForm({ ...bookingForm, contactEmail: e.target.value })
                        }
                        placeholder="passenger@example.com"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Contact Phone (10 digits)
                      </label>
                      <input
                        type="tel"
                        required
                        pattern="^[0-9]{10}$"
                        title="Enter a valid 10-digit phone number"
                        value={bookingForm.contactPhone}
                        onChange={(e) =>
                          setBookingForm({ ...bookingForm, contactPhone: e.target.value })
                        }
                        placeholder="9876543210"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                        <Users className="h-4 w-4 text-indigo-600" />
                        Passengers ({bookingForm.passengers.length})
                      </span>
                      <button
                        type="button"
                        onClick={addPassengerRow}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Passenger
                      </button>
                    </div>

                    <div className="space-y-3">
                      {bookingForm.passengers.map((passenger, idx) => (
                        <div
                          key={idx}
                          className="grid items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-5"
                        >
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              First Name
                            </label>
                            <input
                              type="text"
                              required
                              value={passenger.firstName}
                              onChange={(e) => updatePassenger(idx, 'firstName', e.target.value)}
                              placeholder="Aarav"
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              Last Name
                            </label>
                            <input
                              type="text"
                              required
                              value={passenger.lastName}
                              onChange={(e) => updatePassenger(idx, 'lastName', e.target.value)}
                              placeholder="Sharma"
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              Age
                            </label>
                            <input
                              type="number"
                              required
                              min="1"
                              max="119"
                              value={passenger.age}
                              onChange={(e) => updatePassenger(idx, 'age', e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              Gender
                            </label>
                            <select
                              value={passenger.gender}
                              onChange={(e) => updatePassenger(idx, 'gender', e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                            >
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                          <div className="flex justify-end">
                            {bookingForm.passengers.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removePassengerRow(idx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Remove
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-xs text-slate-500">Estimated Total Fare</p>
                      <p className="text-xl font-bold text-slate-900">
                        ₹
                        {(
                          Number(selectedFlight.price || 0) * bookingForm.passengers.length
                        ).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={bookingLoading}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      <Ticket className="h-4 w-4" />
                      {bookingLoading ? 'Confirming Booking...' : 'Confirm & Issue E-Ticket'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Live Flights Grid */}
            {flightsLoading && flights.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                Loading live flights from <code className="font-mono">/api/flight</code>...
              </div>
            ) : filteredFlights.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Plane className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 font-semibold text-slate-700">No flights available</p>
                <p className="mt-1 text-sm text-slate-500">
                  {isAdmin
                    ? 'Click "Add Flight" above to publish your first flight.'
                    : 'Sign in as an Admin to add flights or refresh to check again.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredFlights.map((flight) => {
                  const seatsLeft = Number(flight.availableSeats ?? 0)
                  const soldOut = seatsLeft <= 0
                  return (
                    <article
                      key={flight.id || flight.flightNumber}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                              {flight.flightNumber}
                            </span>
                            <h3 className="mt-1.5 text-base font-bold text-slate-900">
                              {flight.airline}
                            </h3>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              soldOut
                                ? 'bg-rose-100 text-rose-700'
                                : seatsLeft <= 10
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {soldOut ? 'Sold Out' : `${seatsLeft} seats left`}
                          </span>
                        </div>

                        <div className="my-4 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3">
                          <div>
                            <p className="text-xs text-slate-500">From</p>
                            <p className="text-lg font-bold text-slate-900">{flight.source}</p>
                          </div>
                          <ArrowRight className="h-5 w-5 text-indigo-500" />
                          <div className="text-right">
                            <p className="text-xs text-slate-500">To</p>
                            <p className="text-lg font-bold text-slate-900">{flight.destination}</p>
                          </div>
                        </div>

                        <div className="space-y-1 text-xs text-slate-500">
                          <p className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            Dep: {formatDateTime(flight.departureTime)}
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            Arr: {formatDateTime(flight.arrivalTime)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                        <div>
                          <p className="text-xs text-slate-500">Fare</p>
                          <p className="text-lg font-bold text-slate-900">
                            ₹{Number(flight.price || 0).toLocaleString()}
                          </p>
                        </div>
                        <button
                          onClick={() => openBookingForm(flight)}
                          disabled={soldOut}
                          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 cursor-pointer"
                        >
                          {soldOut ? 'Full' : 'Book'}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
