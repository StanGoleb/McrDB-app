/**
 * Limits on a request that names its rows by identifier.
 *
 * Both are about a POST body carrying a list of ids: the sequence search and the
 * collections view work that way, and the list can be tens of thousands long.
 */

// Above this many targets the server pages the result itself. Below it the whole
// set goes back in one response and the table pages through it locally, which
// avoids a round trip per page for the ordinary case.
export const DIRECT_LIMIT = 2000

// Refuse a list longer than this outright. The query itself has no length
// problem, since the ids are passed as one JSON array rather than as bound
// variables, but a request this large is a mistake rather than a use case.
export const MAX_TARGETS = 50000
