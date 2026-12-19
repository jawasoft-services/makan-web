import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import * as jsx from "react/jsx-runtime"
import ts from "typescript"

// RM20616 helper link (Devon, 19 Dec 2026, "Helper link 404 (Rec.)") — the page a helper invite link
// (https://makanofficial.com/help/<token>, munchies-rn components/team/AddPersonScreen.tsx) lands on without the app.

const DIR = "app/[locale]/help/[token]"
const TOKEN = "Hk3_p9-ZqW2xYv7mN4bT"

function transpile(path) {
  return ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText
}

function loadPage() {
  const exports = {}
  const calls = []
  runInNewContext(transpile(`${DIR}/page.tsx`), {
    exports,
    require(id) {
      if (id === "react/jsx-runtime") return jsx
      if (id === "next/image") return { default: "img" }
      if (id === "next/link") return { default: "Link" }
      if (id === "next-intl/server") return { getTranslations: async (options) => { calls.push(options); return (key) => `Claim.${key}` } }
      if (id === "@/components/standings/public-pages.module.css") return { default: new Proxy({}, { get: (_, key) => String(key) }) }
      if (id === "@/components/site/handoff-title.module.css") return { default: new Proxy({}, { get: (_, key) => String(key) }) }
      if (id === "./HelperGetAppLink") return { default: "HelperGetAppLink" }
      // The page makes no network call and reads no data: any other import fails the test.
      throw new Error(`Unexpected import: ${id}`)
    },
  })
  return { page: exports.default, metadata: exports.metadata, dynamic: exports.dynamic, calls }
}

/** Every element in a rendered tree, depth first. */
function elements(node, out = []) {
  if (Array.isArray(node)) { for (const child of node) elements(child, out); return out }
  if (!node || typeof node !== "object") return out
  out.push(node)
  elements(node.props?.children, out)
  return out
}

const text = (node) => Array.isArray(node) ? node.map(text).join("") : typeof node === "string" ? node : node && typeof node === "object" ? text(node.props?.children) : ""

async function render(token) {
  const { page } = loadPage()
  return elements(await page({ params: Promise.resolve({ locale: "en", token }) }))
}

test("the page stays out of search, is never cached, sends no Referer and carries the approved title", () => {
  const { metadata, dynamic } = loadPage()
  assert.equal(dynamic, "force-dynamic")
  assert.equal(metadata.referrer, "no-referrer")
  assert.equal(metadata.robots.index, false)
  assert.equal(metadata.robots.follow, false)
  assert.equal(metadata.title, "You're invited to help on Makan")
})

test("a valid token shows the invite: Open in Makan opens the app, Get the Makan app carries the link through install", async () => {
  const tree = await render(TOKEN)
  const h1 = tree.filter((el) => el.type === "h1")
  assert.equal(h1.length, 1)
  assert.equal(text(h1[0]), "You're invited to help on Makan")
  assert.ok(tree.some((el) => el.type === "p" && text(el) === "Installing Makan now? Your invite comes with you: Makan opens it after setup. On iPhone, tap Paste when Makan asks."))
  const open = tree.find((el) => el.type === "a" && text(el) === "Open in Makan")
  assert.equal(open.props.href, `makanapp://help/${TOKEN}`)
  const get = tree.find((el) => el.type === "HelperGetAppLink")
  assert.equal(get.props.link, `https://makanofficial.com/help/${TOKEN}`)
  assert.equal(text(get), "Claim.getApp")
  assert.ok(!tree.some((el) => el.type === "Link"))
})

test("a bad token shows the invite-not-available state and never puts the token in a link", async () => {
  for (const token of ["short", "a".repeat(129), "Hk3_p9-ZqW2xYv7m.N4bT", "Hk3_p9-ZqW2xYv7mN4bT%2F..", ""]) {
    const tree = await render(token)
    assert.equal(text(tree.find((el) => el.type === "h1")), "This invite isn’t available", token)
    assert.ok(tree.some((el) => el.type === "p" && text(el) === "The link may be incomplete. Ask your friend to share it again."))
    const home = tree.find((el) => el.type === "Link")
    assert.equal(home.props.href, "/")
    assert.equal(text(home), "Go to Makan")
    assert.ok(!tree.some((el) => el.type === "HelperGetAppLink" || (el.type === "a" && String(el.props.href).startsWith("makanapp:"))))
  }
})

function loadGetApp(kind) {
  const exports = {}
  const carried = []
  runInNewContext(transpile(`${DIR}/HelperGetAppLink.tsx`), {
    exports,
    require(id) {
      if (id === "react/jsx-runtime") return jsx
      if (id === "next/link") return { default: "Link" }
      if (id === "@/lib/carry-link") return { phoneKind: () => kind, goToStoreWithLink: async (...args) => { carried.push(args); return true } }
      throw new Error(`Unexpected import: ${id}`)
    },
  })
  return { GetApp: exports.default, carried }
}

test("on a phone the store button carries the link to the store; on a computer it opens /app", () => {
  const link = `https://makanofficial.com/help/${TOKEN}`
  for (const kind of ["ios", "android"]) {
    const { GetApp, carried } = loadGetApp(kind)
    const el = GetApp({ className: "secondary", link, children: "Get the Makan app" })
    assert.equal(el.props.href, "/app")
    let prevented = false
    el.props.onClick({ preventDefault: () => { prevented = true } })
    assert.equal(prevented, true, kind)
    assert.deepEqual(carried, [[link, "claim"]], kind)
  }
  const { GetApp, carried } = loadGetApp("other")
  let prevented = false
  GetApp({ className: "secondary", link, children: "Get the Makan app" }).props.onClick({ preventDefault: () => { prevented = true } })
  assert.equal(prevented, false)
  assert.deepEqual(carried, [])
})
