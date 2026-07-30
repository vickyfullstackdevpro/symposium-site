'use client'

import { useState, useEffect } from 'react'

export default function AdminPage() {
  const [authed, setAuthed] = useState(false)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [registrations, setRegistrations] = useState([])
  const [loading, setLoading] = useState(false)
  const [filterEvent, setFilterEvent] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')

  async function handleLogin(e) {
    e.preventDefault()
    setLoginError('')
    const res = await fetch('/api/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    const data = await res.json()
    if (res.ok) {
      setAuthed(true)
      loadData()
    } else {
      setLoginError(data.error || 'Wrong password.')
    }
  }

  async function loadData() {
    setLoading(true)
    const res = await fetch('/api/admin-data')
    const data = await res.json()
    if (res.ok) setRegistrations(data.registrations)
    setLoading(false)
  }

  useEffect(() => {
    fetch('/api/admin-data').then((res) => {
      if (res.ok) {
        setAuthed(true)
        loadData()
      }
    })
  }, [])

  const events = [...new Set(registrations.map((r) => r.event_name))]

  const filtered = registrations.filter((r) => {
    if (filterEvent !== 'all' && r.event_name !== filterEvent) return false
    if (filterStatus !== 'all' && r.payment_status !== filterStatus) return false
    return true
  })

  const totalMoney = filtered
    .filter((r) => r.payment_status === 'paid')
    .reduce((sum, r) => sum + Number(r.amount || 0), 0)

  function exportCSV() {
    const rows = [
      ['S.No', 'Registration ID', 'Event', 'Team Name', 'Leader Name', 'Leader Email', 'Leader Phone', 'Amount', 'Status', 'Payment ID', 'Members'],
      ...filtered.map((r, i) => [
        i + 1,
        r.id,
        r.event_name,
        r.team_name,
        r.leader_name,
        r.leader_email,
        r.leader_phone,
        r.amount,
        r.payment_status,
        r.razorpay_payment_id || '',
        r.team_members?.map((m) => m.name).join('; ') || '',
      ]),
    ]
    const csv = rows.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'registrations.csv'
    a.click()
  }

  if (!authed) {
    return (
      <main className="min-h-screen bg-[#FAF7F0] flex items-center justify-center px-6">
        <form onSubmit={handleLogin} className="bg-white rounded-2xl border border-[#EDE8DC] shadow-sm p-8 w-full max-w-sm space-y-4">
          <h1 className="text-xl font-semibold text-[#14213D]">Admin Login</h1>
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
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold text-[#14213D]">Registrations</h1>
          <button onClick={exportCSV} className="bg-[#14213D] text-white px-4 py-2 rounded-lg text-sm font-medium">
            Export CSV
          </button>
        </div>

        <div className="flex gap-3 mb-4">
          <select value={filterEvent} onChange={(e) => setFilterEvent(e.target.value)} className="border border-[#EDE8DC] rounded-lg px-3 py-2 text-sm bg-white">
            <option value="all">All events</option>
            {events.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
          </select>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="border border-[#EDE8DC] rounded-lg px-3 py-2 text-sm bg-white">
            <option value="all">All statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
          </select>
          <span className="text-sm text-[#8B8577] self-center">{filtered.length} results</span>
        </div>

        {loading ? (
          <p>Loading…</p>
        ) : (
          <>
            <div className="bg-white rounded-xl border border-[#EDE8DC] overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FAF7F0] text-[#5B6472] text-left">
                  <tr>
                    <th className="p-3">S.No</th>
                    <th className="p-3">ID</th>
                    <th className="p-3">Event</th>
                    <th className="p-3">Team</th>
                    <th className="p-3">Leader</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Members</th>
                  </tr>
                </thead>
                <tbody className="text-[#14213D]">
                  {filtered.map((r, i) => (
                    <tr key={r.id} className="border-t border-[#EDE8DC]">
                      <td className="p-3">{i + 1}</td>
                      <td className="p-3">{r.id}</td>
                      <td className="p-3">{r.event_name}</td>
                      <td className="p-3">{r.team_name}</td>
                      <td className="p-3">{r.leader_name}</td>
                      <td className="p-3">{r.leader_email}</td>
                      <td className="p-3">₹{r.amount}</td>
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded-full text-xs ${r.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                          {r.payment_status}
                        </span>
                      </td>
                      <td className="p-3">
                        {r.team_members?.length > 0
                          ? r.team_members.map((m) => m.name).join(', ')
                          : 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 text-right text-lg font-semibold text-[#14213D]">
              Total Money = ₹{totalMoney}
            </div>
          </>
        )}
      </div>
    </main>
  )
}