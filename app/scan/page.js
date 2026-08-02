'use client'

import { useState, useEffect, useRef } from 'react'

export default function ScanPage() {
  const [authed, setAuthed] = useState(false)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [admitting, setAdmitting] = useState(false)
  const scannerRef = useRef(null)

  async function handleLogin(e) {
    e.preventDefault()
    setLoginError('')
    const res = await fetch('/api/volunteer-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    if (res.ok) {
      setAuthed(true)
    } else {
      const data = await res.json()
      setLoginError(data.error || 'Wrong password.')
    }
  }

  useEffect(() => {
    if (!authed) return

    let html5QrCode
    import('html5-qrcode').then(({ Html5Qrcode }) => {
      html5QrCode = new Html5Qrcode('qr-reader')
      scannerRef.current = html5QrCode

      html5QrCode
        .start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: 250 },
          (decodedText) => {
            html5QrCode.pause()
            verifyCode(decodedText)
          },
          () => { }
        )
        .catch((err) => console.error('Camera start error:', err))
    })

    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => { })
      }
    }
  }, [authed])

  async function verifyCode(qrContent) {
    setError('')
    setResult(null)
    const res = await fetch('/api/verify-registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qrContent }),
    })
    const data = await res.json()
    if (res.ok) {
      setResult(data.registration)
    } else {
      setError(data.error || 'Verification failed.')
    }
  }

  async function handleAdmit() {
    setAdmitting(true)
    const res = await fetch('/api/admit-registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: result.id }),
    })
    if (res.ok) {
      setResult({ ...result, admit_status: 'admitted' })
    }
    setAdmitting(false)
  }

  function scanNext() {
    setResult(null)
    setError('')
    if (scannerRef.current) {
      scannerRef.current.resume()
    }
  }

  if (!authed) {
    return (
      <main className="min-h-screen bg-[#FAF7F0] flex items-center justify-center px-6">
        <form onSubmit={handleLogin} className="bg-white rounded-2xl border border-[#EDE8DC] shadow-sm p-8 w-full max-w-sm space-y-4">
          <h1 className="text-xl font-semibold text-[#14213D]">Volunteer Login</h1>
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-[#EDE8DC] rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#14213D]/20"
          />
          {loginError && <p className="text-sm text-red-600">{loginError}</p>}
          <button type="submit" className="w-full bg-[#14213D] text-white py-2.5 rounded-lg font-medium">
            Log in
          </button>
        </form>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#FAF7F0] px-6 py-10">
      <div className="max-w-md mx-auto">
        <h1 className="text-xl font-semibold text-[#14213D] mb-4">Scan Entry QR</h1>

        <div id="qr-reader" className="rounded-xl overflow-hidden border border-[#EDE8DC] mb-4" />

        {error && (
          <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3 mb-4">{error}</div>
        )}

        {result && (
          <div className="bg-white rounded-xl border border-[#EDE8DC] p-5 space-y-3">
            <div>
              <p className="text-xs text-[#8B8577]">Team</p>
              <p className="font-semibold text-[#14213D]">{result.team_name}</p>
            </div>
            <div>
              <p className="text-xs text-[#8B8577]">Event</p>
              <p className="text-[#14213D]">{result.event_name}</p>
            </div>
            <div>
              <p className="text-xs text-[#8B8577]">Leader</p>
              <p className="text-[#14213D]">{result.leader_name}</p>
            </div>
            <div>
              <p className="text-xs text-[#8B8577]">Members</p>
              <p className="text-[#14213D]">{result.team_members?.map((m) => m.name).join(', ')}</p>
            </div>
            <div>
              <p className="text-xs text-[#8B8577]">Payment Status</p>
              <p className={result.payment_status === 'paid' ? 'text-emerald-700 font-medium' : 'text-red-600 font-bold'}>
                {result.payment_status === 'paid' ? 'PAID' : 'PENDING / UNPAID'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#8B8577]">Status</p>
              <p className={result.admit_status === 'admitted' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                {result.admit_status === 'admitted' ? 'Already admitted' : 'Not admitted yet'}
              </p>
            </div>

            {result.admit_status !== 'admitted' ? (
              <button
                onClick={handleAdmit}
                disabled={admitting}
                className="w-full bg-[#14213D] text-white py-2.5 rounded-lg font-medium disabled:opacity-50"
              >
                {admitting ? 'Admitting…' : 'Admit team'}
              </button>
            ) : (
              <button
                onClick={scanNext}
                className="w-full bg-[#EDE8DC] text-[#14213D] py-2.5 rounded-lg font-medium"
              >
                Scan next
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  )
}