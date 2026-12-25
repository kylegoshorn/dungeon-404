/** Words for a person when their sign-in ended (overnight, or signed out elsewhere) while the page was still open. */
export const SIGNED_OUT = 'Your session expired. Please sign in again.'
export const BELL_SIGNED_OUT = 'Your sign-in ended, so this was not sent. Your answer is still here. Sign in again, then press Submit Bell Work.'
/** The message an action may show. assertRole's bare "Not authorized" says nothing useful to a student or teacher. */
export function actionError(e: unknown, fallback: string, signedOut = SIGNED_OUT) {
  return e instanceof Error ? (e.message === 'Not authorized' ? signedOut : e.message) : fallback
}
