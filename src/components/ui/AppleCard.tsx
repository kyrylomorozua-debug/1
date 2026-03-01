import { ReactNode } from 'react';

interface AppleCardProps {
  children: ReactNode;
  className?: string;
}

export default function AppleCard({ children, className = "" }: AppleCardProps) {
  return (
    <div className={`apple-card ${className}`}>
      {children}
    </div>
  );
}
