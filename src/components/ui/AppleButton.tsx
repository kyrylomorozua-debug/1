import { ButtonHTMLAttributes, ReactNode, MouseEventHandler } from 'react';

interface AppleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'primary' | 'secondary';
  className?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
}

export default function AppleButton({ 
  children, 
  variant = 'primary', 
  className = "", 
  ...props 
}: AppleButtonProps) {
  const baseClass = variant === 'primary' ? 'apple-button' : 'apple-button-secondary';
  return (
    <button className={`${baseClass} ${className}`} {...props}>
      {children}
    </button>
  );
}
