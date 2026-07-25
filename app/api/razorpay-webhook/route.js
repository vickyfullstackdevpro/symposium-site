import nodemailer from 'nodemailer'

async function sendConfirmationEmail(reg) {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  })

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
        <p>Please keep this email as your confirmation. See you at the event!</p>
      `,
    })
    console.log('EMAIL SENT to', reg.leader_email)
  } catch (err) {
    console.error('GMAIL SEND ERROR:', err)
  }
}