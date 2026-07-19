import type { ReactNode } from "react";

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack: () => void;
  actions?: ReactNode;
  titleId?: string;
  className?: string;
}

/** Shared three-column header whose title stays centered in the window. */
export function PageHeader({
  title,
  subtitle,
  onBack,
  actions,
  titleId,
  className = "",
}: PageHeaderProps) {
  return (
    <header className={`app-header page-header ${className}`.trim()}>
      <div className="page-header-side page-header-leading">
        <button className="header-btn page-back-btn" onClick={onBack}>
          ← 返回
        </button>
      </div>
      <div className="page-header-title">
        <h1 id={titleId}>{title}</h1>
        {subtitle && <span>{subtitle}</span>}
      </div>
      <div className="page-header-side page-header-actions">{actions}</div>
    </header>
  );
}
