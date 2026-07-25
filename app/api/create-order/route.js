import Razorpay from 'razorpay'
import { NextResponse } from 'next/server'

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
})

export async function POST(req) {
  const { amount, registrationId } = await req.json()

  try {
    const order = await razorpay.orders.create({
      amount: amount * 100,
      currency: 'INR',
      receipt: `reg_${registrationId}`,
    })

    return NextResponse.json({ order })
  } catch (error) {
    console.error('RAZORPAY ERROR:', error)
    return NextResponse.json({ error: error.message || 'Unknown error' }, { status: 500 })
  }
}