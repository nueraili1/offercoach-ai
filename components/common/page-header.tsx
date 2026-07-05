import { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, action }: PageHeaderProps) {
  const hasHeading = Boolean(title || subtitle);

  return (
    <header className="hero-card">
      <span className="page-eyebrow">{eyebrow}</span>
      <div className="surface-title-row" style={{ marginTop: hasHeading ? 10 : 0 }}>
        {hasHeading ? (
          <div>
            {title ? <h1 className="page-title">{title}</h1> : null}
            {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
          </div>
        ) : (
          <div />
        )}
        {action}
      </div>
    </header>
  );
}
