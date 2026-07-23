'use client'

import * as React from 'react'

type Props = {
  children: React.ReactNode
  /** Short label for what failed, e.g. "map" or "chart". */
  label?: string
}

type State = { error: Error | null }

// Client-side error boundary so a crash in one widget (e.g. the Leaflet map)
// renders an inline error instead of unmounting the whole React tree, which,
// with no boundary, shows the user a blank white page.
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Keep it in the console too, so it is visible in dev tools.
    console.error(`ErrorBoundary${this.props.label ? ` [${this.props.label}]` : ''} caught:`, error, info)
  }

  render() {
    const { error } = this.state
    if (error) {
      return (
        <div className="mx-auto my-4 max-w-2xl rounded border border-rose-500/40 bg-rose-500/10 p-4 text-left">
          <p className="font-semibold text-rose-700 dark:text-rose-300">
            {this.props.label ? `Nie udało się załadować: ${this.props.label}` : 'Ten fragment strony się nie załadował'}
          </p>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-rose-800 dark:text-rose-200">
            {error.message || String(error)}
          </pre>
          <button
            onClick={() => this.setState({ error: null })}
            className="mt-3 rounded bg-rose-600 px-3 py-1.5 text-sm text-white hover:bg-rose-700"
          >
            Spróbuj ponownie
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
