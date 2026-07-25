import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

export async function POST(req) {
  const body = await req.text()
  const signature = req.headers.get('x-razorpay-signature')

  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(body)
    .digest('hex')

  if (expectedSignature !== signature) {
    return new Response('Invalid signature', { status: 400 })
  }

  const payload = JSON.parse(body)

  if (payload.event === 'payment.captured') {
    const payment = payload.payload.payment.entity
    const orderId = payment.order_id
    const paymentId = payment.id

    const { data: reg, error: findError } = await supabaseAdmin
      .from('registrations')
      .update({
        payment_status: 'paid',
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
      })
      .eq('razorpay_order_id', orderId)
      .select()
      .single()

    if (findError) {
      console.error('DB UPDATE ERROR:', findError)
    }

    if (!findError && reg) {
      await sendConfirmationEmail(reg)
    }
  }

  return new Response('ok', { status: 200 })
}

async function sendConfirmationEmail(reg) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Symposium <onboarding@resend.dev>',
      to: reg.leader_email,
      subject: 'Registration Confirmed - Symposium 2026',
      html: `
        <h2>Registration Confirmed!</h2>
        <p>Hi ${reg.leader_name},</p>
        <p>Your registration for <strong>${reg.event_name}</strong> is confirmed.</p>
        <ul>
          <li><strong>Registration ID:</strong> ${reg.id}</li>
          <li><strong>Team Name:</strong> ${reg.team_name}</li>
          <li><strong>Amount Paid:</strong> ₹${reg.amount}</li>
          <li><strong>Payment ID:</strong> ${reg.razorpay_payment_id}</li>
        </ul>
        <p>Please keep this email as your confirmation. See you at the event!</p>
      `,
    }),
  })

  const data = await res.json()
  if (!res.ok) {
    console.error('RESEND ERROR:', data)
  } else {
    console.log('EMAIL SENT:', data)
  }
}