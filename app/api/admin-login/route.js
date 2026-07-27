import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const MAX_ATTEMPTS = 5
const LOCKOUT_MINUTES = 10

export async function POST(req) {
  const { password } = await req.json()
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'

  // Check existing attempt record for this IP
  const { data: record } = await supabaseAdmin
    .from('login_attempts')
    .select('*')
    .eq('ip', ip)
    .maybeSingle()

  const now = new Date()

  if (record?.locked_until && new Date(record.locked_until) > now) {
    const minutesLeft = Math.ceil((new Date(record.locked_until) - now) / 60000)
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in ${minutesLeft} minute(s).` },
      { status: 429 }
    )
  }

  if (password === process.env.ADMIN_PASSWORD) {
    // Correct password — reset attempts for this IP
    if (record) {
      await supabaseAdmin
        .from('login_attempts')
        .update({ attempt_count: 0, locked_until: null, updated_at: now.toISOString() })
        .eq('ip', ip)
    }

    const response = NextResponse.json({ success: true })
    response.cookies.set('admin_auth', process.env.ADMIN_PASSWORD, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 60 * 60 * 8,
      path: '/',
    })
    return response
  }

  // Wrong password — increment attempt count
  const newCount = (record?.attempt_count || 0) + 1
  const shouldLock = newCount >= MAX_ATTEMPTS

  const updateData = {
    ip,
    attempt_count: shouldLock ? 0 : newCount,
    locked_until: shouldLock
      ? new Date(now.getTime() + LOCKOUT_MINUTES * 60000).toISOString()
      : null,
    updated_at: now.toISOString(),
  }

  if (record) {
    await supabaseAdmin.from('login_attempts').update(updateData).eq('ip', ip)
  } else {
    await supabaseAdmin.from('login_attempts').insert([updateData])
  }

  if (shouldLock) {
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.` },
      { status: 429 }
    )
  }

  return NextResponse.json(
    { error: `Wrong password. ${MAX_ATTEMPTS - newCount} attempt(s) remaining.` },
    { status: 401 }
  )
}