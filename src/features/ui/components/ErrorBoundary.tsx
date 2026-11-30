/**
 * Section-scoped React error boundary that isolates runtime render failures
 * and renders an accessible recovery fallback with a reset trigger.
 */
import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  areaName: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Class-based React error boundary wrapping an individual UI region (identified by `areaName`).
 * Catches descendant render/lifecycle errors and exposes a "Reload section" action to clear error state.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  /** Transitions the boundary into its fallback state with the caught error message. */
  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div
          className="error-boundary"
          role="alert"
          data-testid={`error-boundary-${this.props.areaName.toLowerCase().replace(/\s+/g, '-')}`}
        >
          <h3 className="error-boundary__title">{this.props.areaName} encountered an error</h3>
          <p className="error-boundary__message">{this.state.message}</p>
          <button
            type="button"
            className="error-boundary__retry"
            onClick={this.handleReset}
          >
            Reload section
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
