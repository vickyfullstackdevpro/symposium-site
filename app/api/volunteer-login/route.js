import { NextResponse } from 'next/server'

export async function POST(req) {
  const { password } = await req.json()

  if (password === process.env.VOLUNTEER_PASSWORD) {
    const response = NextResponse.json({ success: true })
    response.cookies.set('volunteer_auth', process.env.VOLUNTEER_PASSWORD, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 60 * 60 * 12,
      path: '/',
    })
    return response
  }

  return NextResponse.json({ error: 'Wrong password.' }, { status: 401 })
}