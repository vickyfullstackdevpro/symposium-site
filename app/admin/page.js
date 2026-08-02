'use client'

import { useState, useEffect } from 'react'

export default function AdminPage() {
  const [authed, setAuthed] = useState(false)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [registrations, setRegistrations] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [loading, setLoading] = useState(false)
  
  // Tab Management
  const [activeTab, setActiveTab] = useState('registrations') // 'registrations' | 'announcements' | 'selection'

  // Registration Filters
  const [filterEvent, setFilterEvent] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')

  // Announcement Form State
  const [annForm, setAnnForm] = useState({ id: null, title: '', description: '' })
  const [processing, setProcessing] = useState(false)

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
    const [regRes, annRes] = await Promise.all([
      fetch('/api/admin-data'),
      fetch('/api/admin-announcements')
    ])
    if (regRes.ok) {
      const data = await regRes.json()
      setRegistrations(data.registrations)
    }
    if (annRes.ok) {
      const data = await annRes.json()
      setAnnouncements(data.announcements)
    }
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

  // -------------------- REGISTRATIONS LOGIC --------------------
  const events = [...new Set(registrations.map((r) => r.event_name))]
  
  const filteredRegs = registrations.filter((r) => {
    if (filterEvent !== 'all' && r.event_name !== filterEvent) return false
    if (filterStatus !== 'all' && r.payment_status !== filterStatus) return false
    return true
  })

  const totalMoney = filteredRegs
    .filter((r) => r.payment_status === 'paid')
    .reduce((sum, r) => sum + Number(r.amount || 0), 0)

  function exportCSV() {
    const rows = [
      ['S.No', 'Registration ID', 'Event', 'Team Name', 'Leader Name', 'Leader Email', 'Leader Phone', 'Amount', 'Status', 'Admit Status', 'Payment ID', 'Members'],
      ...filteredRegs.map((r, i) => [
        i + 1,
        r.id,
        r.event_name,
        r.team_name,
        r.leader_name,
        r.leader_email,
        r.leader_phone,
        r.amount,
        r.payment_status,
        r.admit_status || 'not_admitted',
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

  // -------------------- ANNOUNCEMENTS LOGIC --------------------
  async function saveAnnouncement(e) {
    e.preventDefault()
    setProcessing(true)
    const method = annForm.id ? 'PUT' : 'POST'
    const res = await fetch('/api/admin-announcements', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(annForm)
    })
    if (res.ok) {
      setAnnForm({ id: null, title: '', description: '' })
      loadData()
    }
    setProcessing(false)
  }

  async function deleteAnnouncement(id) {
    if (!confirm('Are you sure you want to delete this announcement?')) return
    await fetch(`/api/admin-announcements?id=${id}`, { method: 'DELETE' })
    loadData()
  }

  // -------------------- SELECTION LOGIC --------------------
  const pptRegistrations = registrations.filter(r => r.presentation_url)

  async function updateSelectionStatus(reg, status) {
    if (!confirm(`Are you sure you want to mark this team as ${status.toUpperCase()}? An email will be sent automatically.`)) return
    
    setProcessing(true)
    const res = await fetch('/api/admin-selection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: reg.id,
        status: status,
        leader_email: reg.leader_email,
        leader_name: reg.leader_name,
        event_name: reg.event_name,
        team_name: reg.team_name
      })
    })

    if (res.ok) {
      alert(`Status updated and email sent to ${reg.leader_email}!`)
      loadData()
    } else {
      alert('Something went wrong.')
    }
    setProcessing(false)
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
    <main className="min-h-screen bg-[#FAF7F0] flex">
      {/* Sidebar Navigation */}
      <div className="w-64 bg-white border-r border-[#EDE8DC] p-6 flex flex-col gap-2 shadow-sm min-h-screen">
        <h2 className="text-xl font-bold text-[#14213D] mb-6 tracking-wide font-orbitron">Tech Blast Admin</h2>
        
        <button 
          onClick={() => setActiveTab('registrations')} 
          className={`text-left px-4 py-3 rounded-lg font-medium transition-all ${activeTab === 'registrations' ? 'bg-[#14213D] text-white shadow-md' : 'text-[#5B6472] hover:bg-[#FAF7F0]'}`}
        >
          📄 All Registrations
        </button>
        
        <button 
          onClick={() => setActiveTab('announcements')} 
          className={`text-left px-4 py-3 rounded-lg font-medium transition-all ${activeTab === 'announcements' ? 'bg-[#14213D] text-white shadow-md' : 'text-[#5B6472] hover:bg-[#FAF7F0]'}`}
        >
          📢 Announcements
        </button>
        
        <button 
          onClick={() => setActiveTab('selection')} 
          className={`text-left px-4 py-3 rounded-lg font-medium transition-all ${activeTab === 'selection' ? 'bg-[#14213D] text-white shadow-md' : 'text-[#5B6472] hover:bg-[#FAF7F0]'}`}
        >
          🎯 PPT Selection
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-10 max-h-screen overflow-y-auto">
        {loading ? (
          <p className="text-[#5B6472] font-medium text-lg animate-pulse">Loading data...</p>
        ) : (
          <div className="max-w-7xl mx-auto">
            
            {/* TAB 1: REGISTRATIONS */}
            {activeTab === 'registrations' && (
              <>
                <div className="flex items-center justify-between mb-6">
                  <h1 className="text-3xl font-bold text-[#14213D]">Event Registrations</h1>
                  <button onClick={exportCSV} className="bg-emerald-600 hover:bg-emerald-700 transition-colors text-white px-5 py-2.5 rounded-lg text-sm font-medium shadow-sm">
                    Export to CSV
                  </button>
                </div>

                <div className="flex gap-4 mb-6">
                  <select value={filterEvent} onChange={(e) => setFilterEvent(e.target.value)} className="border border-[#EDE8DC] shadow-sm rounded-lg px-4 py-2 text-sm bg-white focus:ring-2 focus:ring-[#14213D]/20 outline-none">
                    <option value="all">All Events</option>
                    {events.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
                  </select>
                  <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="border border-[#EDE8DC] shadow-sm rounded-lg px-4 py-2 text-sm bg-white focus:ring-2 focus:ring-[#14213D]/20 outline-none">
                    <option value="all">All Payment Statuses</option>
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                  </select>
                  <span className="text-sm font-medium text-[#8B8577] self-center bg-white px-3 py-1 rounded-full shadow-sm">{filteredRegs.length} total results</span>
                </div>

                <div className="bg-white rounded-xl border border-[#EDE8DC] shadow-sm overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-left uppercase text-xs tracking-wider">
                      <tr>
                        <th className="p-4 font-semibold">S.No</th>
                        <th className="p-4 font-semibold">Event</th>
                        <th className="p-4 font-semibold">Team</th>
                        <th className="p-4 font-semibold">Leader</th>
                        <th className="p-4 font-semibold">Contact</th>
                        <th className="p-4 font-semibold">Amount</th>
                        <th className="p-4 font-semibold">Status</th>
                        <th className="p-4 font-semibold">Admit</th>
                      </tr>
                    </thead>
                    <tbody className="text-slate-800 divide-y divide-[#EDE8DC]">
                      {filteredRegs.map((r, i) => (
                        <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-4 text-slate-500">{i + 1}</td>
                          <td className="p-4 font-medium text-[#14213D]">{r.event_name}</td>
                          <td className="p-4">{r.team_name}</td>
                          <td className="p-4">{r.leader_name}</td>
                          <td className="p-4 text-xs">
                            <p>{r.leader_email}</p>
                            <p className="text-slate-500 mt-1">{r.leader_phone}</p>
                          </td>
                          <td className="p-4 font-medium text-slate-600">₹{r.amount}</td>
                          <td className="p-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${r.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                              {r.payment_status.toUpperCase()}
                            </span>
                          </td>
                          <td className="p-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${r.admit_status === 'admitted' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                              {r.admit_status === 'admitted' ? 'ADMITTED' : 'NOT ADMITTED'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-6 text-right">
                  <p className="text-sm text-slate-500 mb-1">Total revenue collected</p>
                  <p className="text-3xl font-bold text-[#14213D]">₹{totalMoney}</p>
                </div>
              </>
            )}

            {/* TAB 2: ANNOUNCEMENTS */}
            {activeTab === 'announcements' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1">
                  <h1 className="text-2xl font-bold text-[#14213D] mb-6">{annForm.id ? 'Edit' : 'Create'} Announcement</h1>
                  <form onSubmit={saveAnnouncement} className="bg-white p-6 rounded-xl border border-[#EDE8DC] shadow-sm space-y-4">
                    <label className="block">
                      <span className="block text-sm font-medium text-slate-700 mb-1">Title</span>
                      <input required type="text" value={annForm.title} onChange={e => setAnnForm({...annForm, title: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-[#14213D]/20 focus:border-[#14213D]"/>
                    </label>
                    <label className="block">
                      <span className="block text-sm font-medium text-slate-700 mb-1">Description</span>
                      <textarea required rows="4" value={annForm.description} onChange={e => setAnnForm({...annForm, description: e.target.value})} className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-[#14213D]/20 focus:border-[#14213D]"/>
                    </label>
                    <div className="flex gap-3">
                      <button type="submit" disabled={processing} className="flex-1 bg-[#14213D] hover:bg-[#1e325c] text-white py-2.5 rounded-lg font-medium transition-colors">
                        {processing ? 'Saving...' : 'Save Announcement'}
                      </button>
                      {annForm.id && (
                        <button type="button" onClick={() => setAnnForm({ id: null, title: '', description: '' })} className="px-4 py-2.5 border border-slate-300 rounded-lg font-medium text-slate-600 hover:bg-slate-50">
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </div>
                
                <div className="lg:col-span-2">
                  <h1 className="text-2xl font-bold text-[#14213D] mb-6">Live Announcements</h1>
                  <div className="space-y-4">
                    {announcements.map(ann => (
                      <div key={ann.id} className="bg-white p-5 rounded-xl border border-[#EDE8DC] shadow-sm flex justify-between items-start group">
                        <div>
                          <h3 className="text-lg font-semibold text-[#14213D]">{ann.title}</h3>
                          <p className="text-slate-600 mt-1 whitespace-pre-wrap">{ann.description}</p>
                          <p className="text-xs text-slate-400 mt-3">{new Date(ann.created_at).toLocaleString()}</p>
                        </div>
                        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => setAnnForm(ann)} className="text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded text-sm font-medium">Edit</button>
                          <button onClick={() => deleteAnnouncement(ann.id)} className="text-red-600 hover:bg-red-50 px-3 py-1.5 rounded text-sm font-medium">Delete</button>
                        </div>
                      </div>
                    ))}
                    {announcements.length === 0 && <p className="text-slate-500">No announcements yet.</p>}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PPT SELECTION */}
            {activeTab === 'selection' && (
              <>
                <h1 className="text-3xl font-bold text-[#14213D] mb-2">PPT Selection Round</h1>
                <p className="text-slate-500 mb-8">Review uploaded presentations, update statuses, and automatically send result emails to team leaders.</p>

                <div className="bg-white rounded-xl border border-[#EDE8DC] shadow-sm overflow-hidden">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase text-xs tracking-wider border-b border-[#EDE8DC]">
                      <tr>
                        <th className="p-4 font-semibold">Event / Team</th>
                        <th className="p-4 font-semibold">Leader Contact</th>
                        <th className="p-4 font-semibold">Presentation File</th>
                        <th className="p-4 font-semibold">Selection Status</th>
                        <th className="p-4 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE8DC]">
                      {pptRegistrations.map((reg) => (
                        <tr key={reg.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-4">
                            <p className="font-semibold text-[#14213D]">{reg.team_name}</p>
                            <p className="text-xs text-slate-500 mt-1">{reg.event_name}</p>
                          </td>
                          <td className="p-4">
                            <p className="font-medium">{reg.leader_name}</p>
                            <p className="text-xs text-slate-500">{reg.leader_email}</p>
                          </td>
                          <td className="p-4">
                            <a href={reg.presentation_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-medium bg-blue-50 px-3 py-1.5 rounded-md text-xs transition-colors">
                              📄 View File
                            </a>
                          </td>
                          <td className="p-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${
                              reg.selection_status === 'selected' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 
                              reg.selection_status === 'rejected' ? 'bg-red-50 text-red-700 border-red-200' : 
                              'bg-slate-100 text-slate-600 border-slate-300'
                            }`}>
                              {reg.selection_status || 'PENDING'}
                            </span>
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex gap-2 justify-end">
                              <button 
                                onClick={() => updateSelectionStatus(reg, 'selected')}
                                disabled={processing || reg.selection_status === 'selected'}
                                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-30 transition-all"
                              >
                                Select
                              </button>
                              <button 
                                onClick={() => updateSelectionStatus(reg, 'rejected')}
                                disabled={processing || reg.selection_status === 'rejected'}
                                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-30 transition-all"
                              >
                                Reject
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {pptRegistrations.length === 0 && (
                        <tr>
                          <td colSpan="5" className="p-8 text-center text-slate-500">No presentations have been uploaded yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

          </div>
        )}
      </div>
    </main>
  )
}