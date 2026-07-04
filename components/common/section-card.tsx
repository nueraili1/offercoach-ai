import { ReactNode } from "react";

interface SectionCardProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SectionCard({ title, description, action, children, className }: SectionCardProps) {
  return (
    <section className={`section-card ${className ?? ""}`.trim()}>
      {(title || action) && (
        <div className="surface-title-row" style={{ marginBottom: 14 }}>
          <div>
            {title ? <h2 className="section-title">{title}</h2> : null}
            {description ? <p className="section-meta">{description}</p> : null}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
