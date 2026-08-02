import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import nodemailer from 'nodemailer'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

export async function POST(req) {
  const cookieStore = await cookies()
  const auth = cookieStore.get('admin_auth')
  if (!auth || auth.value !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id, status, leader_email, leader_name, event_name, team_name } = await req.json()

  const { error } = await supabaseAdmin
    .from('registrations')
    .update({ selection_status: status })
    .eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Set up Nodemailer for the status email
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  })

  const isSelected = status === 'selected'
  const subject = isSelected 
    ? `Congratulations! Your team is selected for ${event_name} - Tech Blast`
    : `Update on your registration for ${event_name} - Tech Blast`
  
  const htmlContent = isSelected
    ? `<h2>Congratulations, ${leader_name}!</h2>
       <p>We are thrilled to inform you that your team <strong>${team_name}</strong> has been <strong>SELECTED</strong> for the presentation round of ${event_name}.</p>
       <p>Please prepare for the next steps and ensure you bring all necessary materials on the event day.</p>
       <p>See you at the symposium!</p>`
    : `<h2>Hello ${leader_name},</h2>
       <p>Thank you for submitting your presentation for <strong>${team_name}</strong> in ${event_name}.</p>
       <p>Unfortunately, your team has not been selected to advance to the final presentation round this time.</p>
       <p>We appreciate your effort and encourage you to participate in our other events!</p>`

  try {
    await transporter.sendMail({
      from: `"Tech Blast Symposium" <${process.env.GMAIL_USER}>`,
      to: leader_email,
      subject: subject,
      html: htmlContent,
    })
  } catch (err) {
    console.error('Email send failed:', err)
  }

  return NextResponse.json({ success: true })
}