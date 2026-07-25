'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function Home() {
  const [step, setStep] = useState(1)
  const [teamSize, setTeamSize] = useState(1)
  const [members, setMembers] = useState([{ name: '', email: '', phone: '', college: '' }])
  const [form, setForm] = useState({
    event_name: '',
    team_name: '',
    leader_name: '',
    leader_email: '',
    leader_phone: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('info')

  function updateTeamSize(size) {
    setTeamSize(size)
    const newMembers = Array.from({ length: size }, (_, i) => members[i] || { name: '', email: '', phone: '', college: '' })
    setMembers(newMembers)
  }

  function updateMember(index, field, value) {
    const updated = [...members]
    updated[index][field] = value
    setMembers(updated)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setMessage('')

    const amount = 500

    const { data: registration, error: regError } = await supabase
      .from('registrations')
      .insert([{
        event_name: form.event_name,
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

    const membersToInsert = members.map((m, i) => ({
      registration_id: registration.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      college: m.college,
      role: i === 0 ? 'leader' : 'member',
    }))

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

    // Save the order ID so the webhook can find and confirm this registration
    await supabase
      .from('registrations')
      .update({ razorpay_order_id: orderData.order.id })
      .eq('id', registration.id)

    const options = {
      key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      amount: orderData.order.amount,
      currency: 'INR',
      name: 'Symposium 2026',
      description: `Registration — ${form.event_name}`,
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

  const steps = [
    { n: 1, label: 'Event details' },
    { n: 2, label: 'Team members' },
    { n: 3, label: 'Payment' },
  ]

  return (
    <main className="min-h-screen bg-[#FAF7F0]">
      <div className="max-w-2xl mx-auto px-6 py-16">
        {/* Header */}
        <div className="mb-10">
          <p className="text-xs tracking-widest uppercase text-[#B5852E] font-medium mb-2" style={{ fontFamily: 'Inter' }}>
            Symposium 2026
          </p>
          <h1
            className="text-4xl text-[#14213D] leading-tight"
            style={{ fontFamily: 'Fraunces', fontWeight: 600 }}
          >
            Register your team
          </h1>
          <p className="text-[#5B6472] mt-2" style={{ fontFamily: 'Inter' }}>
            Takes about three minutes. You'll pay securely at the end.
          </p>
        </div>

        {/* Stepper */}
        <div className="flex items-center mb-10">
          {steps.map((s, i) => (
            <div key={s.n} className="flex items-center flex-1">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                    step >= s.n ? 'bg-[#14213D] text-white' : 'bg-[#E8E3D8] text-[#8B8577]'
                  }`}
                  style={{ fontFamily: 'Inter' }}
                >
                  {s.n}
                </div>
                <span
                  className={`text-sm hidden sm:block ${step >= s.n ? 'text-[#14213D]' : 'text-[#8B8577]'}`}
                  style={{ fontFamily: 'Inter' }}
                >
                  {s.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className={`flex-1 h-px mx-3 ${step > s.n ? 'bg-[#14213D]' : 'bg-[#E8E3D8]'}`} />
              )}
            </div>
          ))}
        </div>

        {/* Form card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-[#EDE8DC] shadow-sm p-8 space-y-6"
          style={{ fontFamily: 'Inter' }}
        >
          {/* Section 1 */}
          <div className="space-y-4">
            <h2 className="text-xs uppercase tracking-wider text-[#8B8577] font-medium">Event & team</h2>
            <Field
              label="Event name"
              value={form.event_name}
              onChange={(v) => setForm({ ...form, event_name: v })}
              placeholder="e.g. Code Sprint"
            />
            <Field
              label="Team name"
              value={form.team_name}
              onChange={(v) => setForm({ ...form, team_name: v })}
              placeholder="e.g. Byte Force"
            />
          </div>

          <div className="h-px bg-[#EDE8DC]" />

          {/* Section 2 */}
          <div className="space-y-4">
            <h2 className="text-xs uppercase tracking-wider text-[#8B8577] font-medium">Team leader</h2>
            <Field
              label="Full name"
              value={form.leader_name}
              onChange={(v) => setForm({ ...form, leader_name: v })}
            />
            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Email"
                type="email"
                value={form.leader_email}
                onChange={(v) => setForm({ ...form, leader_email: v })}
              />
              <Field
                label="Phone"
                value={form.leader_phone}
                onChange={(v) => setForm({ ...form, leader_phone: v })}
              />
            </div>
          </div>

          <div className="h-px bg-[#EDE8DC]" />

          {/* Section 3 */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-wider text-[#8B8577] font-medium">Team members</h2>
              <select
                className="text-sm border border-[#EDE8DC] rounded-lg px-3 py-1.5 text-[#14213D] focus:outline-none focus:ring-2 focus:ring-[#14213D]/20"
                value={teamSize}
                onChange={(e) => updateTeamSize(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} member{n > 1 ? 's' : ''}</option>
                ))}
              </select>
            </div>

            {members.map((m, i) => (
              <div key={i} className="bg-[#FAF7F0] rounded-xl p-4 space-y-3">
                <p className="text-sm font-medium text-[#14213D]">
                  {i === 0 ? 'Leader' : `Member ${i + 1}`}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Field
                    small
                    label="Name"
                    value={m.name}
                    onChange={(v) => updateMember(i, 'name', v)}
                  />
                  <Field
                    small
                    label="College"
                    value={m.college}
                    onChange={(v) => updateMember(i, 'college', v)}
                  />
                  <Field
                    small
                    label="Email"
                    value={m.email}
                    onChange={(v) => updateMember(i, 'email', v)}
                  />
                  <Field
                    small
                    label="Phone"
                    value={m.phone}
                    onChange={(v) => updateMember(i, 'phone', v)}
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={submitting}
            onClick={() => setStep(3)}
            className="w-full bg-[#14213D] hover:bg-[#1D2E52] text-white font-medium py-3.5 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting ? 'Preparing payment…' : 'Continue to payment — ₹500'}
          </button>

          {message && (
            <div
              className={`text-sm rounded-lg p-3 ${
                messageType === 'error'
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

function Field({ label, value, onChange, type = 'text', placeholder, small }) {
  return (
    <label className="block">
      <span className={`block text-[#5B6472] mb-1 ${small ? 'text-xs' : 'text-sm'}`}>{label}</span>
      <input
        type={type}
        required
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full border border-[#EDE8DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14213D]/20 focus:border-[#14213D] transition-colors ${
          small ? 'text-sm px-3 py-2' : 'px-4 py-2.5'
        }`}
      />
    </label>
  )
}