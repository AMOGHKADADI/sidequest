'use client'

import { Component, type ReactNode } from 'react'

interface AdErrorBoundaryProps {
  fallback: ReactNode
  onError?: () => void
  children: ReactNode
}

interface AdErrorBoundaryState {
  failed: boolean
}

/**
 * Isolates ad rendering failures so a broken creative or provider component
 * can never take down the quest feed. The fallback is a graceful collapse by
 * default. Reports through onError once per failure.
 */
export class AdErrorBoundary extends Component<AdErrorBoundaryProps, AdErrorBoundaryState> {
  state: AdErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(): AdErrorBoundaryState {
    return { failed: true }
  }

  componentDidCatch(): void {
    this.props.onError?.()
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
