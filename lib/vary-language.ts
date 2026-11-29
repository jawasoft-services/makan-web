/** Adds Accept-Language and Cookie to the response's Vary header, keeping whatever it already lists. */
export function varyOnLanguage(response: Response) {
  const listed = (response.headers.get("Vary") ?? "").split(",").map((v) => v.trim()).filter(Boolean)
  for (const name of ["Accept-Language", "Cookie"]) {
    if (!listed.some((v) => v.toLowerCase() === name.toLowerCase())) listed.push(name)
  }
  response.headers.set("Vary", listed.join(", "))
}
