'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'

function sanitizeText(value) {
  return value.replace(/[^a-zA-Z0-9 ]/g, '')
}

function sanitizePhone(value) {
  return value.replace(/[^0-9]/g, '').slice(0, 10)
}

function sanitizeEmail(value) {
  return value.replace(/[^a-zA-Z0-9. @]/g, '')
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export default function Home() {
  const [events, setEvents] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [teamSize, setTeamSize] = useState(1)
  const [members, setMembers] = useState([])
  const [pptFile, setPptFile] = useState(null)
  
  const [form, setForm] = useState({
    team_name: '',
    leader_name: '',
    leader_email: '',
    leader_phone: '',
    leader_college: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('info')
  const [isModalOpen, setIsModalOpen] = useState(false)

  const scrollRef = useRef(null)
  const [isHovered, setIsHovered] = useState(false)

  useEffect(() => {
    async function loadData() {
      const [{ data: evData }, { data: annData }] = await Promise.all([
        supabase.from('events').select('*').order('event'),
        supabase.from('announcements').select('*').order('created_at', { ascending: false })
      ])
      if (evData) setEvents(evData)
      if (annData) setAnnouncements(annData)
    }
    loadData()
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el || isHovered || announcements.length === 0) return

    let animationFrameId
    const scroll = () => {
      // Don't scroll if all items fit on the screen (e.g. on Desktop where they wrap)
      if (el.scrollWidth <= el.clientWidth) return

      if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 1) {
        el.scrollLeft = 0
      } else {
        el.scrollLeft += 1 
      }
      animationFrameId = requestAnimationFrame(scroll)
    }
    
    animationFrameId = requestAnimationFrame(scroll)
    return () => cancelAnimationFrame(animationFrameId)
  }, [isHovered, announcements])

  const selectedEvent = events.find((ev) => ev.id === Number(selectedEventId))
  const minSize = selectedEvent?.min_size || 1
  const maxSize = selectedEvent?.max_size || 5

  function handleEventChange(id) {
    setSelectedEventId(id)
    setPptFile(null)
    const ev = events.find((e) => e.id === Number(id))
    if (ev) {
      const min = ev.min_size || 1
      updateTeamSize(min)
    }
  }

  function handleFileChange(e) {
    const file = e.target.files[0]
    if (file && file.size > 10 * 1024 * 1024) {
      setMessageType('error')
      setMessage('File must be less than 10MB')
      e.target.value = ''
      setPptFile(null)
      return
    }
    setPptFile(file)
  }

  function updateTeamSize(size) {
    setTeamSize(size)
    const additionalCount = Math.max(size - 1, 0)
    const newMembers = Array.from({ length: additionalCount }, (_, i) =>
      members[i] || { name: '', email: '', phone: '', college: form.leader_college }
    )
    setMembers(newMembers)
  }

  function updateMember(index, field, value) {
    const updated = [...members]
    updated[index][field] = value
    setMembers(updated)
  }

  function handleLeaderCollegeChange(value) {
    setForm({ ...form, leader_college: value })
    setMembers((prev) =>
      prev.map((m) => (m.college === form.leader_college || m.college === '' ? { ...m, college: value } : m))
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()

    if (!selectedEvent) {
      setMessageType('error')
      setMessage('Please select an event.')
      return
    }

    if (teamSize < minSize || teamSize > maxSize) {
      setMessageType('error')
      setMessage(`This event requires a team size between ${minSize} and ${maxSize}.`)
      return
    }

    if (selectedEvent.event.toLowerCase().includes('paper presentation') && !pptFile) {
      setMessageType('error')
      setMessage('Please upload your presentation file.')
      return
    }

    if (!isValidEmail(form.leader_email)) {
      setMessageType('error')
      setMessage('Please enter a valid leader email address.')
      return
    }

    if (form.leader_phone.length !== 10) {
      setMessageType('error')
      setMessage('Leader phone number must be exactly 10 digits.')
      return
    }

    for (const m of members) {
      if (!isValidEmail(m.email)) {
        setMessageType('error')
        setMessage(`Please enter a valid email for ${m.name || 'a team member'}.`)
        return
      }
      if (m.phone.length !== 10) {
        setMessageType('error')
        setMessage(`Phone number must be exactly 10 digits for ${m.name || 'a team member'}.`)
        return
      }
    }

    const allEmails = [form.leader_email.toLowerCase(), ...members.map((m) => m.email.toLowerCase())]
    const allPhones = [form.leader_phone, ...members.map((m) => m.phone)]

    if (new Set(allEmails).size !== allEmails.length) {
      setMessageType('error')
      setMessage('Each team member must have a different email address.')
      return
    }

    if (new Set(allPhones).size !== allPhones.length) {
      setMessageType('error')
      setMessage('Each team member must have a different phone number.')
      return
    }

    setSubmitting(true)
    setMessage('Processing...')

    const { data: existing, error: checkError } = await supabase
      .from('registrations')
      .select('id')
      .eq('event_name', selectedEvent.event)
      .eq('team_name', form.team_name)
      .eq('payment_status', 'paid')

    if (checkError) {
      setMessageType('error')
      setMessage('Could not verify registration: ' + checkError.message)
      setSubmitting(false)
      return
    }

    if (existing && existing.length > 0) {
      setMessageType('error')
      setMessage('This Email or Team Name is already registered and paid for this event.')
      setSubmitting(false)
      return
    }

    let presentation_url = null
    if (selectedEvent.event.toLowerCase().includes('paper presentation') && pptFile) {
      setMessage('Uploading presentation...')
      const fileExt = pptFile.name.split('.').pop()
      const fileName = `${Date.now()}_${form.team_name.replace(/[^a-zA-Z0-9]/g, '_')}.${fileExt}`
      
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('presentations')
        .upload(fileName, pptFile)

      if (uploadError) {
        setMessageType('error')
        setMessage('File upload failed: ' + uploadError.message)
        setSubmitting(false)
        return
      }
      presentation_url = supabase.storage.from('presentations').getPublicUrl(fileName).data.publicUrl
    }

    setMessage('Initiating payment...')
    const amount = selectedEvent.price

    const { data: pendingMatch } = await supabase
      .from('registrations')
      .select('id')
      .eq('event_name', selectedEvent.event)
      .eq('team_name', form.team_name)
      .eq('leader_email', form.leader_email)
      .eq('payment_status', 'pending')
      .maybeSingle()

    let registration

    if (pendingMatch) {
      const { data: updated, error: updateError } = await supabase
        .from('registrations')
        .update({
          leader_name: form.leader_name,
          leader_phone: form.leader_phone,
          amount: amount,
          presentation_url: presentation_url || null,
        })
        .eq('id', pendingMatch.id)
        .select()
        .single()

      if (updateError) {
        setMessageType('error')
        setMessage('Something went wrong updating your registration: ' + updateError.message)
        setSubmitting(false)
        return
      }

      registration = updated
      await supabase.from('team_members').delete().eq('registration_id', registration.id)
    } else {
      const { data: inserted, error: regError } = await supabase
        .from('registrations')
        .insert([{
          event_name: selectedEvent.event,
          team_name: form.team_name,
          leader_name: form.leader_name,
          leader_email: form.leader_email,
          leader_phone: form.leader_phone,
          amount: amount,
          presentation_url: presentation_url || null,
          payment_status: 'pending',
        }])
        .select()
        .single()

      if (regError) {
        setMessageType('error')
        setMessage('Something went wrong saving your registration: ' + regError.message)
        setSubmitting(false)
        return
      }

      registration = inserted
    }

    const membersToInsert = [
      {
        registration_id: registration.id,
        name: form.leader_name,
        email: form.leader_email,
        phone: form.leader_phone,
        college: form.leader_college,
        team_name: form.team_name,
        role: 'leader',
      },
      ...members.map((m) => ({
        registration_id: registration.id,
        name: m.name,
        email: m.email,
        phone: m.phone,
        college: m.college,
        team_name: form.team_name,
        role: 'member',
      })),
    ]

    const { error: memberError } = await supabase
      .from('team_members')
      .insert(membersToInsert)

    if (memberError) {
      setMessageType('error')
      setMessage('Something went wrong saving your team: ' + memberError.message)
      setSubmitting(false)
      return
    }

    const orderRes = await fetch('/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, registrationId: registration.id }),
    })
    const orderData = await orderRes.json()

    if (orderData.error) {
      setMessageType('error')
      setMessage('Payment setup failed: ' + orderData.error)
      setSubmitting(false)
      return
    }

    await supabase
      .from('registrations')
      .update({ razorpay_order_id: orderData.order.id })
      .eq('id', registration.id)

    const options = {
      key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      amount: orderData.order.amount,
      currency: 'INR',
      name: 'Symposium 2026',
      description: `Registration — ${selectedEvent.event}`,
      order_id: orderData.order.id,
      handler: function () {
        setMessageType('success')
        setMessage(`Payment received. Your registration ID is ${registration.id}. A confirmation email is on its way.`)
      },
      prefill: {
        name: form.leader_name,
        email: form.leader_email,
        contact: form.leader_phone,
      },
      theme: { color: '#1e3a8a' },
    }

    const rzp = new window.Razorpay(options)
    rzp.open()
    setSubmitting(false)
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-800 font-sans">
      <header className="sticky top-0 z-40 flex justify-center items-center py-4 px-6 bg-white border-b border-slate-100 shadow-sm">
        <div className="flex items-center gap-5">
          <img src="/Img/logo.png" alt="College Logo" className="h-10 sm:h-14 object-contain transition-transform hover:scale-105 cursor-pointer" />
          <img src="/Img/title.png" alt="Symposium Title" className="h-10 sm:h-14 object-contain transition-transform hover:scale-105 cursor-pointer" />
        </div>
      </header>

      <main className="flex-1 flex justify-center items-center text-center px-5 py-12 md:py-20">
        <div className="max-w-3xl animate-fade-in-up">
          {/* Organized by Department Tag */}
          <p className="uppercase tracking-widest text-xs sm:text-sm text-[#1e3a8a] font-semibold mb-4 sm:mb-6">
            Department of Computer Science and Engineering presents
          </p>
          <h1 className="font-orbitron text-5xl sm:text-7xl md:text-8xl font-bold bg-gradient-to-r from-[#1e3a8a] to-[#6d28d9] bg-clip-text text-transparent leading-tight mb-2">
            Tech Blast
          </h1>
          <h2 className="italic text-2xl sm:text-4xl text-[#b45309] font-medium mb-5">
            Thotta Thookerelam
          </h2>
          <p className="text-slate-500 text-sm sm:text-base max-w-xl mx-auto mb-10 leading-relaxed">
            Join us for the most exciting technical symposium of the year. Showcase your skills, compete with the best, and win amazing prizes!
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-gradient-to-r from-[#1e3a8a] to-[#6d28d9] text-white px-10 py-4 text-lg font-semibold rounded-full shadow-lg shadow-purple-500/20 hover:-translate-y-1 hover:shadow-xl hover:shadow-purple-500/30 transition-all uppercase tracking-wider"
          >
            Register Now
          </button>
        </div>
      </main>

      <section className="py-12 md:py-16 px-0 md:px-5 text-center bg-white w-full overflow-hidden">
        <h3 className="text-2xl sm:text-3xl font-semibold text-[#1e3a8a] mb-10 px-5">Latest Announcements</h3>
        
        {/* Adjusted classes: flex-wrap on md+, overflow-hidden on md+, pointer reset on md+ */}
        <div 
          ref={scrollRef}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onTouchStart={() => setIsHovered(true)}
          onTouchEnd={() => setIsHovered(false)}
          className="flex md:flex-wrap md:justify-center gap-6 max-w-6xl mx-auto overflow-x-auto md:overflow-visible no-scrollbar px-6 md:px-0 pb-8 -mb-4 cursor-grab md:cursor-auto active:cursor-grabbing md:active:cursor-auto"
        >
          {announcements.length > 0 ? (
            announcements.map((ann) => (
              <div key={ann.id} className="shrink-0 w-[85vw] md:w-80 bg-white border border-slate-200 p-6 rounded-xl text-left shadow-sm hover:-translate-y-2 hover:shadow-lg hover:border-[#6d28d9] transition-all cursor-pointer md:cursor-auto">
                <h4 className="text-[#6d28d9] font-semibold text-lg mb-2">{ann.title}</h4>
                <p className="text-slate-500 text-sm whitespace-pre-wrap">{ann.description}</p>
              </div>
            ))
          ) : (
            <p className="text-slate-400 w-full text-center">Stay tuned! Announcements will appear here.</p>
          )}
        </div>
      </section>

      {/* NEW: Events Breakdown Section */}
      <section className="py-12 md:py-16 px-5 text-center bg-slate-50 border-t border-slate-100">
        <h3 className="text-2xl sm:text-3xl font-semibold text-[#1e3a8a] mb-3">Events Breakdown</h3>
        <p className="text-slate-500 max-w-2xl mx-auto mb-10 text-sm md:text-base">Get ready to compete in our thrilling lineup of technical and non-technical events designed to test your limits.</p>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-left hover:shadow-md hover:border-[#1e3a8a]/20 transition-all">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center text-2xl mb-4">💻</div>
            <h4 className="text-[#14213D] font-semibold text-lg mb-2">Hackathon</h4>
            <p className="text-slate-500 text-sm">A 24-hour coding marathon to build innovative solutions for real-world problem statements.</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-left hover:shadow-md hover:border-[#1e3a8a]/20 transition-all">
            <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-lg flex items-center justify-center text-2xl mb-4">📄</div>
            <h4 className="text-[#14213D] font-semibold text-lg mb-2">Paper Presentation</h4>
            <p className="text-slate-500 text-sm">Showcase your research and technical communication skills in front of our expert panel.</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-left hover:shadow-md hover:border-[#1e3a8a]/20 transition-all">
            <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center text-2xl mb-4">🐛</div>
            <h4 className="text-[#14213D] font-semibold text-lg mb-2">Code Debugging</h4>
            <p className="text-slate-500 text-sm">Test your eye for detail. Find and fix bugs in complex code snippets against the clock.</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-left hover:shadow-md hover:border-[#1e3a8a]/20 transition-all">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center text-2xl mb-4">🎯</div>
            <h4 className="text-[#14213D] font-semibold text-lg mb-2">Technical Quiz</h4>
            <p className="text-slate-500 text-sm">Compete with the sharpest minds and test your core computer science fundamentals.</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-left hover:shadow-md hover:border-[#1e3a8a]/20 transition-all">
            <div className="w-12 h-12 bg-red-50 text-red-600 rounded-lg flex items-center justify-center text-2xl mb-4">🎮</div>
            <h4 className="text-[#14213D] font-semibold text-lg mb-2">Surprise Events</h4>
            <p className="text-slate-500 text-sm">Expect the unexpected! Fun, on-the-spot challenges to keep the energy high.</p>
          </div>
        </div>
      </section>

      <section className="relative w-full min-h-[250px] bg-cover bg-center flex justify-center items-center p-8 mt-0 bg-[linear-gradient(rgba(0,0,0,0.75),rgba(0,0,0,0.75)),url('/Img/college-bottom.jpg')]">
        <div className="text-center max-w-lg w-full text-white">
          <h3 className="font-orbitron text-xl mb-4 tracking-widest uppercase">Get in Touch</h3>
          <p className="text-slate-300 text-xs sm:text-sm my-1">
            <strong className="text-white">Email:</strong> symposium@mahendra.edu
          </p>
          <p className="text-slate-300 text-xs sm:text-sm my-1">
            <strong className="text-white">Phone:</strong> +91 98765 43210
          </p>
          <p className="text-slate-300 text-xs sm:text-sm my-1">
            <strong className="text-white">Location:</strong> Mahendra Institute of Technology Campus
          </p>
        </div>
      </section>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white my-8 p-6 sm:p-8 rounded-2xl max-w-xl w-full relative shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-5 text-slate-400 text-3xl hover:text-red-500 transition-colors"
            >
              &times;
            </button>

            <h2 className="text-2xl font-semibold text-[#1e3a8a] mb-6 text-center font-orbitron">
              Register for Tech Blast
            </h2>

            <form onSubmit={handleSubmit} className="space-y-6 text-left">
              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Event & Team</h3>
                <Select
                  label="Event"
                  value={selectedEventId}
                  onChange={handleEventChange}
                  placeholder="Select an event"
                  options={events.map((ev) => ({ value: ev.id, label: `${ev.event} — ₹${ev.price}` }))}
                />
                
                {selectedEvent?.event?.toLowerCase().includes('paper presentation') && (
                  <label className="block bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <span className="block text-slate-500 mb-2 text-sm font-medium">Upload Presentation (PDF/PPTX) *</span>
                    <input
                      type="file"
                      accept=".pdf,.ppt,.pptx"
                      onChange={handleFileChange}
                      required
                      className="w-full text-base sm:text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-[#1e3a8a] file:text-white hover:file:bg-[#6d28d9] transition-all cursor-pointer"
                    />
                    <span className="block text-xs text-slate-400 mt-2">Max file size: 10MB</span>
                  </label>
                )}

                <Field
                  label="Team name"
                  value={form.team_name}
                  onChange={(v) => setForm({ ...form, team_name: v })}
                  placeholder="e.g. Byte Force"
                  sanitize="text"
                />
              </div>

              <div className="h-px bg-slate-200" />

              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Team Leader</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Full name" value={form.leader_name} onChange={(v) => setForm({ ...form, leader_name: v })} sanitize="text" />
                  <Field label="College" value={form.leader_college} onChange={handleLeaderCollegeChange} sanitize="text" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Email" type="email" value={form.leader_email} onChange={(v) => setForm({ ...form, leader_email: v })} sanitize="email" />
                  <Field label="Phone" value={form.leader_phone} onChange={(v) => setForm({ ...form, leader_phone: v })} sanitize="phone" />
                </div>
              </div>

              <div className="h-px bg-slate-200" />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Team Size</h3>
                  <Select
                    value={teamSize}
                    onChange={(v) => updateTeamSize(Number(v))}
                    disabled={!selectedEvent}
                    options={Array.from({ length: maxSize - minSize + 1 }, (_, i) => minSize + i).map((n) => ({
                      value: n,
                      label: `${n} member${n > 1 ? 's' : ''} (incl. leader)`,
                    }))}
                    compact
                  />
                </div>

                {selectedEvent && (
                  <p className="text-xs text-slate-500">
                    This event requires {minSize === maxSize ? `exactly ${minSize}` : `${minSize}–${maxSize}`} member(s).
                  </p>
                )}

                {members.map((m, i) => (
                  <div key={i} className="bg-slate-50 rounded-xl p-4 space-y-3 border border-slate-200">
                    <p className="text-sm font-medium text-[#1e3a8a]">Member {i + 2}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field small label="Name" value={m.name} onChange={(v) => updateMember(i, 'name', v)} sanitize="text" />
                      <Field small label="College" value={m.college} onChange={(v) => updateMember(i, 'college', v)} sanitize="text" />
                      <Field small label="Email" value={m.email} onChange={(v) => updateMember(i, 'email', v)} sanitize="email" />
                      <Field small label="Phone" value={m.phone} onChange={(v) => updateMember(i, 'phone', v)} sanitize="phone" />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#1e3a8a] hover:bg-[#6d28d9] text-white font-medium py-3.5 rounded-xl transition-colors disabled:opacity-50 text-sm sm:text-base uppercase tracking-wider"
              >
                {submitting
                  ? 'Processing...'
                  : selectedEvent
                    ? `Continue to payment — ₹${selectedEvent.price}`
                    : 'Continue to payment'}
              </button>

              {message && (
                <div
                  className={`text-sm rounded-lg p-3 ${
                    messageType === 'error'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : messageType === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                  }`}
                >
                  {message}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function Field({ label, value, onChange, type = 'text', placeholder, small, sanitize }) {
  function handleChange(e) {
    let v = e.target.value
    if (sanitize === 'text') v = sanitizeText(v)
    if (sanitize === 'phone') v = sanitizePhone(v)
    if (sanitize === 'email') v = sanitizeEmail(v)
    onChange(v)
  }

  return (
    <label className="block">
      <span className={`block text-slate-500 mb-1 ${small ? 'text-xs' : 'text-sm'}`}>{label}</span>
      <input
        type={type}
        required
        value={value}
        placeholder={placeholder}
        onChange={handleChange}
        inputMode={sanitize === 'phone' ? 'numeric' : undefined}
        className={`w-full border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 focus:border-[#1e3a8a] transition-colors ${
          small ? 'text-base sm:text-sm px-3 py-2' : 'text-base sm:text-sm px-4 py-2.5'
        }`}
      />
    </label>
  )
}

function Select({ label, value, onChange, options, placeholder, disabled, compact }) {
  return (
    <label className="block">
      {label && <span className="block text-sm text-slate-500 mb-1">{label}</span>}
      <div className="relative">
        <select
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full appearance-none border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 focus:border-[#1e3a8a] transition-colors disabled:opacity-50 ${
            compact ? 'text-base sm:text-sm px-3 py-1.5 pr-8' : 'text-base sm:text-sm px-4 py-2.5 pr-9'
          }`}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <svg
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </label>
  )
}