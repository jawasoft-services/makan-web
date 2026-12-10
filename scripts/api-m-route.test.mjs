import assert from "node:assert/strict"
import test from "node:test"

import { lane } from "./share-v2-test-lane.mjs"

const run = lane()
const { POST } = run.load("app/api/m/route.ts")
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148"
let ip = 0
const send = (body, headers = {}) => new Request("https://www.makanofficial.com/api/m", {
  method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
  headers: { origin: "https://www.makanofficial.com", "user-agent": PHONE, "x-forwarded-for": `203.0.113.${++ip}`, ...headers },
})

async function logged(request) {
  const before = run.logs.length
  assert.equal((await POST(request)).status, 204)
  return run.logs.slice(before).map(line => JSON.parse(line))
}

test("a page press is written as one structured line with its device and nothing else", async () => {
  const [line, ...rest] = await logged(send({ e: "element_clicked", p: "/partner", kind: "button", label: "Send to Devon", email: "x@y.z" }))
  assert.equal(rest.length, 0)
  assert.equal(line.message, "makan_web_event")
  assert.deepEqual(line.makan_web_event, { e: "element_clicked", p: "/partner", kind: "button", label: "Send to Devon", device: "phone" })
  assert.ok(!JSON.stringify(line).includes("203.0.113"), "the IP address is never written")
})

test("other sites, crawlers, oversized and malformed bodies are dropped silently", async () => {
  assert.deepEqual(await logged(send({ e: "page_view", p: "/" }, { origin: "https://evil.example", "sec-fetch-site": "cross-site" })), [])
  assert.deepEqual(await logged(send({ e: "page_view", p: "/" }, { "user-agent": "Googlebot/2.1" })), [])
  assert.deepEqual(await logged(send({ e: "page_view", p: "/", label: "x".repeat(2000) })), [])
  assert.deepEqual(await logged(send("{not json")), [])
  assert.deepEqual(await logged(send({ e: "purchase", p: "/" })), [])
})

// W1 (Devon, 10 Dec 2026): App Hosting hands the route "Google" as every user agent, so the browser's own class wins.
test("the device the browser sends is preferred to the user agent header; an unknown one falls back to the header", async () => {
  const google = { "user-agent": "Google" }
  for (const device of ["phone", "tablet", "computer"]) {
    const [line] = await logged(send({ e: "page_view", p: "/", device }, google))
    assert.equal(line.makan_web_event.device, device)
  }
  const [line] = await logged(send({ e: "page_view", p: "/", device: "smart-fridge" }, google))
  assert.equal(line.makan_web_event.device, "computer")
  const [own] = await logged(send({ e: "page_view", p: "/" }))
  assert.equal(own.makan_web_event.device, "phone")
})

test("a crawler that reaches the route under its own name is dropped even when the body names a device", async () => {
  assert.deepEqual(await logged(send({ e: "page_view", p: "/", device: "phone" }, { "user-agent": "Mozilla/5.0 (compatible; bingbot/2.0)" })), [])
})

test("a share landing and an /app redirect are written with their fixed fields only", async () => {
  const [landing] = await logged(send({ e: "share_landing_viewed", p: "/u/redacted", link_kind: "profile", source: "share", device: "phone", uid: "x" }, { "user-agent": "Google" }))
  assert.deepEqual(landing.makan_web_event, { e: "share_landing_viewed", p: "/u/redacted", link_kind: "profile", source: "share", device: "phone" })
  const [redirect] = await logged(send({ e: "app_redirect_opened", p: "/app", platform: "android", source: "qr", device: "phone" }, { "user-agent": "Google" }))
  assert.deepEqual(redirect.makan_web_event, { e: "app_redirect_opened", p: "/app", platform: "android", source: "qr", device: "phone" })
})

test("one address is capped after a burst", async () => {
  const headers = { "x-forwarded-for": "198.51.100.7" }
  let written = 0
  for (let i = 0; i < 80; i++) written += (await logged(send({ e: "page_view", p: "/" }, headers))).length
  assert.ok(written >= 60 && written < 80, String(written))
})
