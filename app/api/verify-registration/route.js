import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

export async function POST(req) {
  const cookieStore = await cookies()
  const auth = cookieStore.get('volunteer_auth')
  if (!auth || auth.value !== process.env.VOLUNTEER_PASSWORD) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { qrContent } = await req.json()
  const [id, token] = (qrContent || '').split(':')

  if (!id || !token) {
    return NextResponse.json({ error: 'Invalid QR code.' }, { status: 400 })
  }

  const { data: reg, error } = await supabaseAdmin
    .from('registrations')
    .select('*, team_members(*)')
    .eq('id', id)
    .eq('qr_token', token)
    .eq('payment_status', 'paid')
    .maybeSingle()

  if (error || !reg) {
    return NextResponse.json({ error: 'Invalid or fake QR code — not found in database.' }, { status: 404 })
  }

  return NextResponse.json({ registration: reg })
}