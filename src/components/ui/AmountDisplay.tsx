import React from 'react';

interface AmountDisplayProps {
  amount: number;
  currency?: string;
  className?: string;
  showSign?: boolean;
}

export default function AmountDisplay({ 
  amount, 
  currency = 'грн', 
  className = '',
  showSign = true
}: AmountDisplayProps) {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  
  const colorClass = isNegative ? 'text-red-500' : 'text-emerald-600';
  const sign = showSign ? (isNegative ? '-' : '+') : '';
  
  return (
    <span className={`${colorClass} font-bold ${className}`}>
      {sign}{absAmount.toLocaleString('uk-UA')} {currency}
    </span>
  );
}
