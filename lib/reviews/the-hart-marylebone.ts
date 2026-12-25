import type { Review } from "./types"

const orderSummary = "Order the duck to share. At £60 it fed the three of us, and it was the standout. The £29 steak with mushrooms was very good too."

/** Words approved by Devon, 25 Dec 2026 ("Approve the review"), from Devon's own answers and the bill. */
export const theHartMarylebone: Review = {
  slug: "the-hart-marylebone",
  orderSummary,
  title: "The Hart Marylebone Review: What to Order & the £142.31 Bill",
  h1: "The Hart, Marylebone review: the £60 duck is worth it",
  dek: "Dinner for three in Marylebone: what we ate, the £142.31 bill in full, and whether I'd go back.",
  metaDescription:
    "A first-hand review of The Hart on Blandford Street, Marylebone: the £60 duck to share, the steak and mushrooms, and the £142.31 bill for three.",
  datePublished: "2026-12-25",
  dateModified: "2026-12-25",
  visitDate: "2026-11-15",
  author: {
    name: "Devon Makepeace",
    role: "Founder, Makan",
    url: "https://www.makanofficial.com/manifesto",
  },
  restaurant: {
    name: "The Hart",
    makanSlug: "the-hart-marylebone-4acf60",
    cuisine: ["British"],
    street: "56 Blandford Street",
    locality: "London",
    citySlug: "london",
    region: "Greater London",
    postalCode: "W1U 7JA",
    country: "GB",
    telephone: "+44 20 3468 1647",
    priceRange: "£££",
    url: "https://www.thehartw1.com/",
    sameAs: [],
  },
  quickFacts: [
    { label: "Where", value: "56 Blandford Street, Marylebone, London W1U 7JA" },
    { label: "We paid", value: "£142.31 for three (about £47 each), including 12.5% service" },
    { label: "Go for", value: "The duck, to share" },
    { label: "Visited", value: "15 November 2026, dinner for three" },
  ],
  bill: {
    lines: [
      { item: "Duck, bitter leaves", price: "£60.00" },
      { item: "Steak, mushroom", price: "£29.00" },
      { item: "Chips", price: "£7.00" },
      { item: "Familia Castaño Monastrell, 3 glasses", price: "£28.50" },
      { item: "House still water", price: "£1.00" },
      { item: "Charity donation (Pub Club)", price: "£1.00" },
    ],
    subtotal: "£126.50",
    serviceLabel: "Service (discretionary 12.5%)",
    service: "£15.81",
    total: "£142.31",
    perHead: "~£47",
    covers: 3,
  },
  meals: [
    {
      caption: "The duck, big enough for three. Photo: @ridorichard.",
      alt: "Sliced pink duck with bitter leaves and sauce on an oval plate at The Hart",
      photo: "/blog/the-hart-marylebone/duck.webp",
      mealId: "1zZTjwkVn9Wg7jYgehMH",
    },
    {
      caption: "Steak and mushrooms, £29. Photo: @ridorichard.",
      alt: "Sliced steak with mushrooms and sauce on a white plate at The Hart, with chips behind",
      photo: "/blog/the-hart-marylebone/steak.webp",
      mealId: "zDenFY4jC0XEuJParu1G",
    },
  ],
  faq: [
    { q: "What should I order at The Hart?", a: orderSummary },
    {
      q: "How much is dinner at The Hart?",
      a: "Ours was £142.31 for three, or about £47 each. That included three glasses of wine and a discretionary 12.5% service charge.",
    },
    { q: "Where is The Hart?", a: "56 Blandford Street, Marylebone, London W1U 7JA, on the corner of Chiltern Street." },
    { q: "Who owns The Hart?", a: "Public House Group, which also runs The Pelican and The Hero." },
  ],
  blocks: [
    { kind: "quickFacts" },
    {
      kind: "lead",
      text: "A £60 duck is a lot to put on a pub bill. At The Hart in Marylebone, I'd order it again. Three of us went for dinner on a Sunday in November, shared the duck and a steak, and paid £142.31 with wine and service.",
    },
    { kind: "h2", text: "Where it is" },
    {
      kind: "p",
      text: "The Hart is at 56 Blandford Street, on the corner of Chiltern Street. It's run by Public House Group, the people behind The Pelican and The Hero. There's a pub on the ground floor and dining rooms upstairs.",
    },
    { kind: "h2", text: "What we ordered, and what to get" },
    {
      kind: "p",
      text: "**Get the duck.** It was big enough for the three of us to share. The meat was pink and cooked perfectly, the flavour was rich and delicious, and the sauce was to die for. It came with bitter leaves. It's £60, so it looks expensive on its own line. Split three ways, it's £20 each.",
    },
    {
      kind: "p",
      text: "The steak with mushrooms was very good too, and at £29 I thought it was strong for the price. If the duck hadn't been on the table, I'd be telling you about the steak.",
    },
    {
      kind: "p",
      text: "We had one portion of chips and three glasses of Monastrell, a Spanish red, at £9.50 a glass.",
    },
    {
      kind: "ul",
      items: [
        "**Duck, bitter leaves (£60):** the standout, and one to share",
        "**Steak, mushroom (£29):** a strong steak for the price",
      ],
    },
    { kind: "h2", text: "The bill, in full" },
    {
      kind: "p",
      text: "Three of us, dinner with a glass of wine each. These are the prices from our visit, and the menu changes, so check it before you go.",
    },
    { kind: "bill" },
    { kind: "p", text: "That's about £47 each." },
    { kind: "h2", text: "Would I go back?" },
    { kind: "p", text: "Yes, for an occasion. Bring two people and order the duck." },
    { kind: "meals" },
    { kind: "faq" },
    { kind: "cta" },
  ],
}
