'use client'

import { useState, useEffect } from 'react'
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
  const [selectedEventId, setSelectedEventId] = useState('')
  const [teamSize, setTeamSize] = useState(1)
  const [members, setMembers] = useState([])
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

  useEffect(() => {
    async function loadEvents() {
      const { data, error } = await supabase.from('events').select('*').order('event')
      if (!error) setEvents(data)
    }
    loadEvents()
  }, [])

  const selectedEvent = events.find((ev) => ev.id === Number(selectedEventId))
  const minSize = selectedEvent?.min_size || 1
  const maxSize = selectedEvent?.max_size || 5

  function handleEventChange(id) {
    setSelectedEventId(id)
    const ev = events.find((e) => e.id === Number(id))
    if (ev) {
      const min = ev.min_size || 1
      updateTeamSize(min)
    }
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
    // Keep members' college in sync unless they've been individually edited already
    setMembers((prev) => prev.map((m) => (m.college === form.leader_college || m.college === '' ? { ...m, college: value } : m)))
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

    // Check every email and phone in the team is unique (leader + all members)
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
    setMessage('')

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
      theme: { color: '#14213D' },
    }

    const rzp = new window.Razorpay(options)
    rzp.open()
    setSubmitting(false)
  }

  return (
    <main className="min-h-screen bg-[#FAF7F0]">
      <div className="max-w-2xl mx-auto px-6 py-16">
        <div className="mb-10">
          <p className="text-xs tracking-widest uppercase text-[#B5852E] font-medium mb-2" style={{ fontFamily: 'Inter' }}>
            Symposium 2026
          </p>
          <h1 className="text-4xl text-[#14213D] leading-tight" style={{ fontFamily: 'Fraunces', fontWeight: 600 }}>
            Register your team
          </h1>
          <p className="text-[#5B6472] mt-2" style={{ fontFamily: 'Inter' }}>
            Takes about three minutes. You'll pay securely at the end.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-[#EDE8DC] shadow-sm p-8 space-y-6"
          style={{ fontFamily: 'Inter' }}
        >
          <div className="space-y-4">
            <h2 className="text-xs uppercase tracking-wider text-[#8B8577] font-medium">Event & team</h2>

            <Select
              label="Event"
              value={selectedEventId}
              onChange={handleEventChange}
              placeholder="Select an event"
              options={events.map((ev) => ({ value: ev.id, label: `${ev.event} — ₹${ev.price}` }))}
            />

            <Field
              label="Team name"
              value={form.team_name}
              onChange={(v) => setForm({ ...form, team_name: v })}
              placeholder="e.g. Byte Force"
              sanitize="text"
            />
          </div>

          <div className="h-px bg-[#EDE8DC]" />

          <div className="space-y-4">
            <h2 className="text-xs uppercase tracking-wider text-[#8B8577] font-medium">Team leader</h2>
            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Full name"
                value={form.leader_name}
                onChange={(v) => setForm({ ...form, leader_name: v })}
                sanitize="text"
              />
              <Field
                label="College"
                value={form.leader_college}
                onChange={handleLeaderCollegeChange}
                sanitize="text"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Email"
                type="email"
                value={form.leader_email}
                onChange={(v) => setForm({ ...form, leader_email: v })}
                sanitize="email"
              />
              <Field
                label="Phone"
                value={form.leader_phone}
                onChange={(v) => setForm({ ...form, leader_phone: v })}
                sanitize="phone"
              />
            </div>
          </div>

          <div className="h-px bg-[#EDE8DC]" />

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-wider text-[#8B8577] font-medium">Team size</h2>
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
              <p className="text-xs text-[#8B8577]">
                This event requires {minSize === maxSize ? `exactly ${minSize}` : `${minSize}–${maxSize}`} member(s).
              </p>
            )}

            {members.length > 0 && (
              <p className="text-xs text-[#8B8577]">Add details for the rest of your team below.</p>
            )}

            {members.map((m, i) => (
              <div key={i} className="bg-[#FAF7F0] rounded-xl p-4 space-y-3">
                <p className="text-sm font-medium text-[#14213D]">
                  Member {i + 2}
                </p>
                <div className="grid grid-cols-2 gap-3">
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
            className="w-full bg-[#14213D] hover:bg-[#1D2E52] text-white font-medium py-3.5 rounded-xl transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Preparing payment…'
              : selectedEvent
                ? `Continue to payment — ₹${selectedEvent.price}`
                : 'Continue to payment'}
          </button>

          {message && (
            <div
              className={`text-sm rounded-lg p-3 ${messageType === 'error'
                ? 'bg-red-50 text-red-700'
                : messageType === 'success'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-blue-50 text-blue-700'
                }`}
            >
              {message}
            </div>
          )}
        </form>

        <p className="text-center text-xs text-[#8B8577] mt-6" style={{ fontFamily: 'Inter' }}>
          Payments are processed securely by Razorpay.
        </p>
      </div>
    </main>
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
      <span className={`block text-[#5B6472] mb-1 ${small ? 'text-xs' : 'text-sm'}`}>{label}</span>
      <input
        type={type}
        required
        value={value}
        placeholder={placeholder}
        onChange={handleChange}
        inputMode={sanitize === 'phone' ? 'numeric' : undefined}
        className={`w-full border border-[#EDE8DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14213D]/20 focus:border-[#14213D] transition-colors ${small ? 'text-sm px-3 py-2' : 'px-4 py-2.5'
          }`}
      />
    </label>
  )
}

function Select({ label, value, onChange, options, placeholder, disabled, compact }) {
  return (
    <label className="block">
      {label && <span className="block text-sm text-[#5B6472] mb-1">{label}</span>}
      <div className="relative">
        <select
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full appearance-none border border-[#EDE8DC] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#14213D]/20 focus:border-[#14213D] transition-colors disabled:opacity-50 disabled:bg-[#FAF7F0] ${
            compact ? 'text-sm px-3 py-1.5 pr-8' : 'px-4 py-2.5 pr-9'
          }`}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <svg
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8B8577]"
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </label>
  )
}