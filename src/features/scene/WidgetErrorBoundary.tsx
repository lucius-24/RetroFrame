import { Component, type ReactNode } from "react";

interface Props {
  widgetId: string;
  children: ReactNode;
  fallback?: ReactNode;
  onRetry?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error boundary for widget isolation (PRD Section 26 原则五).
 * One widget failing must not crash the whole scene.
 */
export class WidgetErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error(`[Widget ${this.props.widgetId}] Error:`, error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="widget-error">
          <span className="widget-error-icon">⚠</span>
          <span className="widget-error-msg">{this.props.widgetId} 加载失败</span>
          <button
            className="widget-error-retry"
            onClick={() => {
              if (this.props.onRetry) {
                this.props.onRetry();
                return;
              }
              this.setState({ hasError: false, error: null });
            }}
          >
            重试
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
