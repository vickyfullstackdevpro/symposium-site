import { NextResponse } from 'next/server'

export async function POST(req) {
  const { password } = await req.json()

  console.log('Received password length:', password?.length)
  console.log('Env password length:', process.env.ADMIN_PASSWORD?.length)
  console.log('Match:', password === process.env.ADMIN_PASSWORD)

  if (password === process.env.ADMIN_PASSWORD) {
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

  return NextResponse.json({ success: false }, { status: 401 })
}