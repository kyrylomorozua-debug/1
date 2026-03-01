import { ReactNode } from 'react';

interface DataTableShellProps {
  headers: string[];
  children: ReactNode;
  className?: string;
}

export default function DataTableShell({ headers, children, className = "" }: DataTableShellProps) {
  return (
    <div className={`w-full overflow-x-auto custom-scrollbar ${className}`}>
      <table className="w-full high-density-table">
        <thead>
          <tr>
            {headers.map((header, index) => (
              <th key={index}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {children}
        </tbody>
      </table>
    </div>
  );
}
