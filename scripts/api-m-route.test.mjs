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

test("one address is capped after a burst", async () => {
  const headers = { "x-forwarded-for": "198.51.100.7" }
  let written = 0
  for (let i = 0; i < 80; i++) written += (await logged(send({ e: "page_view", p: "/" }, headers))).length
  assert.ok(written >= 60 && written < 80, String(written))
})
