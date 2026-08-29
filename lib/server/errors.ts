import { NextResponse } from 'next/server'

/**
 * Standard 500 for an API route.
 *
 * The exception text carries filesystem paths, SQL fragments and column names,
 * so it is written to the server log and never to the response. Clients get a
 * fixed message they can show as-is.
 */
export function serverError(scope: string, err: unknown) {
  console.error(`${scope} error`, err)
  return NextResponse.json({ error: 'Internal error. Please try again.' }, { status: 500 })
}
