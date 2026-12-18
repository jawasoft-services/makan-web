import { DECISION_HOME } from './decision-home'
import { WEBSITE_FIXTURES } from './website-fixtures'

// Devon approved the new copy for local review only. The fixture guard also
// refuses to start on hosted deployments, even if both flags were set.
export const HOME_PREVIEW = DECISION_HOME && WEBSITE_FIXTURES && process.env.MAKAN_HOME_PREVIEW === '1'
