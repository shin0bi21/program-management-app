import type { ReactNode } from 'react';
import './PageHeader.css';

interface PageHeaderProps {
  title: string;
  actions?: ReactNode;
  filters?: ReactNode;
  search?: ReactNode;
  view?: ReactNode;
}

/**
 * Displays a page heading with adjacent actions, followed by view, filters, and search controls.
 * At widths up to 768px, search occupies a full row below the other controls.
 * @example <PageHeader title="Tasks" actions={<button>Add task</button>} />
 */
export default function PageHeader({ title, actions, filters, search, view }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="title-row">
        <h1 className="title">{title}</h1>
        {actions}
      </div>
      <div className="controls">
        {view && <div className="view">{view}</div>}
        {filters && <div className="filters">{filters}</div>}
        {search && <div className="search">{search}</div>}
      </div>
    </header>
  );
}
