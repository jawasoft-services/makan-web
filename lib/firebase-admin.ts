import { WEBSITE_FIXTURES } from '@/lib/website-fixtures'
import { initializeApp, getApps, applicationDefault, type App } from "firebase-admin/app"
import { getFirestore, Firestore } from "firebase-admin/firestore"

// RM20934: no stored key is read here. On Firebase App Hosting, Application Default
// Credentials are the backend's own service account (makan-website@); locally they are
// your gcloud sign-in (`gcloud auth application-default login`).
function getApp(): App | null {
  if (getApps().length) return getApps()[0]
  try {
    return initializeApp({
      credential: applicationDefault(),
      projectId: process.env.FIREBASE_PROJECT_ID ?? "munchies-expo",
    })
  } catch {
    return null
  }
}

let _db: Firestore | null = null

export function getDb(): Firestore | null {
  if (WEBSITE_FIXTURES) return null
  if (_db) return _db
  const app = getApp()
  if (!app) return null
  _db = getFirestore(app)
  return _db
}
