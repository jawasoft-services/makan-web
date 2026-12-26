import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import 'server-only'
import { google } from 'googleapis'
import { Impersonated } from 'google-auth-library'

const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets'

/**
 * Returns a client scoped to the Sheets API. No stored key is read (RM20934).
 *
 * On Firebase App Hosting the backend's own service account signs in; the leads
 * sheet is shared with it as Editor, and that sharing is the access control.
 *
 * Locally, set GOOGLE_SHEETS_IMPERSONATE_SERVICE_ACCOUNT to sign in as that same
 * account from your gcloud login (README "Local real-delivery review").
 *
 * With neither available the request to Sheets fails; there is no wider fallback.
 */
export function getSheetsAuth() {
  if (WEBSITE_FIXTURES) throw new Error("Sheets is disabled in website fixtures.")

  // Local previews can reuse the website identity without exporting a service-account key.
  const localPrincipal = process.env.GOOGLE_SHEETS_IMPERSONATE_SERVICE_ACCOUNT
  if (localPrincipal) return (async () => new Impersonated({
    sourceClient: await new google.auth.GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient(),
    targetPrincipal: localPrincipal,
    targetScopes: [SHEETS_SCOPE],
    lifetime: 3600,
  }))()

  return new google.auth.GoogleAuth({ scopes: [SHEETS_SCOPE] })
}
