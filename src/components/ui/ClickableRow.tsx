import { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

interface ClickableRowProps {
  children: ReactNode;
  href: string;
  className?: string;
  key?: string | number;
}

export default function ClickableRow({ children, href, className = "" }: ClickableRowProps) {
  const navigate = useNavigate();

  return (
    <tr 
      onClick={() => navigate(href)}
      className={`cursor-pointer transition-colors hover:bg-black/[0.02] ${className}`}
    >
      {children}
    </tr>
  );
}
