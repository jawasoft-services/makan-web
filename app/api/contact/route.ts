import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import { NextResponse } from "next/server"
import { Resend } from "resend"
import { google } from "googleapis"
import {
  htmlEscape,
  sanitizeSubject,
  parseSafeJson,
  isBotByHoneypot,
  isAllowedOrigin,
  FIELD_MAX,
  ALLOWED_ORIGINS,
} from "@/lib/api-validation"
import { getSheetsAuth } from "@/lib/sheets-auth"
import { clientAddress, rateLimited } from "@/lib/rate-limit"
import { turnstilePassed } from "@/lib/turnstile"
import { withinDailySendCap } from "@/lib/send-cap"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// A person sends a form a few times at most; each send costs an email and a
// Sheets write. The daily cap (lib/send-cap.ts) is the global control.
const LIMIT = { burst: 5, perMinute: 2 }

type ContactSource = "contact" | "android-waitlist"

async function appendToSheet(name: string, email: string, source: ContactSource) {
  const sheetId = process.env.GOOGLE_SHEET_ID
  if (!sheetId) return

  const auth = await getSheetsAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const now = new Date().toISOString()

  await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId,
    range: "Sheet1!A:D",
    // RAW prevents Sheets from interpreting leading =/+/-/@ as formulas
    // (CSV/formula injection — attacker submits =IMPORTXML(...) etc.).
    valueInputOption: "RAW",
    requestBody: {
      values: [[now, name, email, source]],
    },
  })
}

interface ContactBody {
  name?: string
  email?: string
  source?: ContactSource
  website?: string // honeypot
  turnstileToken?: string
}

export async function POST(request: Request) {
  try {
    // 1. Same-site check — block browser-based cross-site POSTs.
    if (!isAllowedOrigin(request, ALLOWED_ORIGINS)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 })
    }
    if (rateLimited(request, "contact", LIMIT)) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 })
    }

    // 2. Size-capped JSON parse — reject oversized bodies up front.
    const body = await parseSafeJson<ContactBody>(request)
    if (!body) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 })
    }

    // 3. Honeypot — silently 200 to bots so we don't signal the trap.
    if (isBotByHoneypot(body)) {
      return NextResponse.json({ success: true })
    }

    const { name, email } = body
    if (body.source !== undefined && body.source !== "contact" && body.source !== "android-waitlist") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 })
    }
    const source: ContactSource = body.source ?? "contact"

    // 4. Per-field validation + length caps.
    if (source === "contact" && (typeof name !== 'string' || !name.trim() || name.length > FIELD_MAX.name)) {
      return NextResponse.json({ error: "Name is required." }, { status: 400 })
    }
    if (
      typeof email !== 'string' || !email.trim() ||
      email.length > FIELD_MAX.email ||
      !EMAIL_RE.test(email.trim())
    ) {
      return NextResponse.json(
        { error: "A valid email is required." },
        { status: 400 },
      )
    }

    // 5. Turnstile — after the cheap checks, so bots pay for nothing upstream.
    if (!(await turnstilePassed(body.turnstileToken, clientAddress(request)))) {
      return NextResponse.json({ error: "Verification failed." }, { status: 400 })
    }
    if (!(await withinDailySendCap(source === "android-waitlist" ? "waitlist" : "contact"))) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 })
    }

    const trimmedName = source === "android-waitlist" ? "Android waitlist" : name!.trim()
    const trimmedEmail = email.trim()

    if (WEBSITE_FIXTURES) return email.trim() === "fail@example.test"
      ? NextResponse.json({ error: "Fixture delivery failure.", fixture: true }, { status: 503, headers: { "Cache-Control": "no-store" } })
      : NextResponse.json({ success: true, fixture: true }, { headers: { "Cache-Control": "no-store" } })

    const resend = new Resend(process.env.RESEND_API_KEY)
    const toAddress = process.env.CONTACT_EMAIL ?? "team@makanofficial.com"
    const fromAddress =
      process.env.RESEND_FROM ?? "Makan Website <onboarding@resend.dev>"

    const isAndroidWaitlist = source === "android-waitlist"
    const heading = isAndroidWaitlist
      ? "New Android launch notification signup"
      : "New contact form submission"
    const [emailResult] = await Promise.all([
      resend.emails.send({
        from: fromAddress,
        to: toAddress,
        // Strip CR/LF (header injection) + cap length.
        subject: sanitizeSubject(
          isAndroidWaitlist
            ? `Android launch notification: ${trimmedEmail}`
            : `New contact form submission from ${trimmedName}`,
        ),
        // HTML-escape every user value before interpolating into HTML.
        html: `
          <div style="font-family: system-ui, sans-serif; max-width: 480px;">
            <h2 style="margin: 0 0 16px;">${heading}</h2>
            ${isAndroidWaitlist ? "" : `<p style="margin: 0 0 8px;"><strong>Name:</strong> ${htmlEscape(trimmedName)}</p>`}
            <p style="margin: 0 0 24px;"><strong>Email:</strong> ${htmlEscape(trimmedEmail)}</p>
            <hr style="border: none; border-top: 1px solid #eee;" />
            <p style="margin: 16px 0 0; color: #999; font-size: 13px;">
              Sent from makanofficial.com · ${source}
            </p>
          </div>
        `,
      }),
      appendToSheet(trimmedName, trimmedEmail, source).catch((err) => {
        console.error("Google Sheets error:", err)
      }),
    ])

    if (emailResult.error) {
      console.error("Resend error:", emailResult.error)
      return NextResponse.json(
        { error: "Something went wrong. Please try again." },
        { status: 500 },
      )
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("Contact API error:", err)
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    )
  }
}
