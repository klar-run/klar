import { Component, type ReactNode } from 'react'

/** Keeps a failed lazy chart (a chunk that will not load, a prop that changed) from taking the page down. */
export class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
