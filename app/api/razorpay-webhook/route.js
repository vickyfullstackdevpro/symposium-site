import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'
import nodemailer from 'nodemailer'
import QRCode from 'qrcode'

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
    const qrToken = crypto.randomBytes(16).toString('hex')

    const { data: reg, error: findError } = await supabaseAdmin
      .from('registrations')
      .update({
        payment_status: 'paid',
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        qr_token: qrToken,
      })
      .eq('razorpay_order_id', orderId)
      .select()
      .single()

    if (findError) {
      console.error('DB UPDATE ERROR:', findError)
    }

    if (!findError && reg) {
      const { data: teamMembers } = await supabaseAdmin
        .from('team_members')
        .select('name, role')
        .eq('registration_id', reg.id)

      await sendConfirmationEmail(reg, teamMembers || [])
    }
  }

  return new Response('ok', { status: 200 })
}

async function sendConfirmationEmail(reg, teamMembers) {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  })

  const membersList = teamMembers
    .map((m) => `<li>${m.name}${m.role === 'leader' ? ' (Leader)' : ''}</li>`)
    .join('')

  const qrContent = `${reg.id}:${reg.qr_token}`
  const qrBuffer = await QRCode.toBuffer(qrContent, { width: 300 })

  try {
    await transporter.sendMail({
      from: `"Symposium 2026" <${process.env.GMAIL_USER}>`,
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
        <p><strong>Team Members:</strong></p>
        <ul>${membersList}</ul>
        <p><strong>Show this QR code at the entrance on the day of the event:</strong></p>
        <img src="cid:qrcode" alt="Entry QR Code" />
        <p>Please keep this email as your confirmation. See you at the event!</p>
      `,
      attachments: [
        {
          filename: 'entry-qr.png',
          content: qrBuffer,
          cid: 'qrcode',
        },
      ],
    })
    console.log('EMAIL SENT to', reg.leader_email)
  } catch (err) {
    console.error('GMAIL SEND ERROR:', err)
  }
}