// RM20363 — claim links (/claim/<token>) open the installed app on "Is this your
// restaurant?". MakanDev claims them too so testers can scan a dev venue's QR.
// Indonesian browsers are localised to /id/claim/<token>; the app opens that form too.
// RM20333 — restaurant and dish links (/p/<placeId>[/<dishId>]) open the installed app the same way;
// the friend without the app gets the web page.
const CLAIM_COMPONENTS = [
  { "/": "/claim/*", comment: "Open a venue claim link in Makan" },
  { "/": "/id/claim/*", comment: "Open an Indonesian venue claim link in Makan" },
  { "/": "/p/*", comment: "Open a restaurant or dish link in Makan" },
  { "/": "/id/p/*", comment: "Open an Indonesian restaurant or dish link in Makan" },
  // RM20356 — the verification email's Continue link returns to the app's Verify screen.
  { "/": "/verified", comment: "Return to Makan after verifying an email address" },
  // RM20616 funnel audit (Devon, 19 Dec 2026, "Build, no Paste card"): every link the app shares (utils/shareLinks.ts:
  // /places/<slug>, /meal/<id>, /u/<slug>) opens the installed app, which lands it on its shared-link screen; the friend
  // without the app still gets the web page. City and area lists stay on the web: components match in order, so the
  // exclusions come first.
  { "/": "/places/city/*", exclude: true, comment: "City lists stay on the website" },
  { "/": "/id/places/city/*", exclude: true, comment: "City lists stay on the website" },
  { "/": "/places/area/*", exclude: true, comment: "Area lists stay on the website" },
  { "/": "/id/places/area/*", exclude: true, comment: "Area lists stay on the website" },
  { "/": "/places/*", comment: "Open a shared venue link in Makan" },
  { "/": "/id/places/*", comment: "Open an Indonesian shared venue link in Makan" },
  { "/": "/meal/*", comment: "Open a shared meal link in Makan" },
  { "/": "/id/meal/*", comment: "Open an Indonesian shared meal link in Makan" },
  { "/": "/u/*", comment: "Open a shared profile link in Makan" },
  { "/": "/id/u/*", comment: "Open an Indonesian shared profile link in Makan" },
  // RM20616 helper link (Devon, 19 Dec 2026, "Helper link 404 (Rec.)"): the owner's "Invite with a link" opens the
  // installed app on the invite (munchies-rn app/help/[token].tsx). English only: the app has no /id/help route.
  { "/": "/help/*", comment: "Open a helper invite link in Makan" },
]

export function GET() {
  return Response.json(
    {
      applinks: {
        apps: [],
        details: [{
          appIDs: ["T3Z49Z9YUB.com.makanofficial.makanapp"],
          // Claim only a complete fragment-bearing invite. If an intermediary
          // removes the fragment, iOS leaves the existing web landing in charge.
          components: [{
            "/": `/invite/${"?".repeat(12)}`,
            "#": `s=${"?".repeat(43)}`,
            comment: "Open a complete table invite in Makan",
          }, ...CLAIM_COMPONENTS],
        }, {
          appIDs: ["T3Z49Z9YUB.com.makanofficial.makandev"],
          components: CLAIM_COMPONENTS,
        }],
      },
    },
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=300, s-maxage=3600",
      },
    },
  )
}
