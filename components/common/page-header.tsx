import { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, action }: PageHeaderProps) {
  return (
    <header className="hero-card">
      <span className="page-eyebrow">{eyebrow}</span>
      <div className="surface-title-row" style={{ marginTop: 10 }}>
        <div>
          <h1 className="page-title">{title}</h1>
          {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </header>
  );
}
