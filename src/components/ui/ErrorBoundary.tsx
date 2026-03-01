import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-10 flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center text-red-500">
            <AlertCircle size={32} />
          </div>
          <h2 className="text-xl font-bold">Щось пішло не так</h2>
          <p className="text-sm text-black/60 max-w-md">
            {this.state.error?.message || 'Сталася непередбачена помилка при відображенні сторінки.'}
          </p>
          <button 
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-black text-white rounded-xl text-sm font-medium"
          >
            Оновити сторінку
          </button>
        </div>
      );
    }

    return (this as any).props.children;
  }
}
