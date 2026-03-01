import { useEffect, useState } from 'react';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';

export type ToastData = {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
};

const toastIcons = {
  success: <CheckCircle className="text-emerald-500" size={20} />,
  error: <AlertCircle className="text-red-500" size={20} />,
  info: <Info className="text-blue-500" size={20} />,
};

const Toast = ({ toast, onDismiss }: { key?: number, toast: ToastData, onDismiss: (id: number) => void }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 5000);

    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div className="bg-white rounded-2xl shadow-xl p-4 flex items-start gap-3 w-80 animate-in fade-in slide-in-from-top-4">
      {toastIcons[toast.type]}
      <p className="flex-1 text-sm text-black/80 font-medium pr-4">{toast.message}</p>
      <button onClick={() => onDismiss(toast.id)} className="p-1 text-black/20 hover:text-black/60 transition-colors">
        <X size={16} />
      </button>
    </div>
  );
};

export const ToastContainer = ({ toasts, onDismiss }: { toasts: ToastData[], onDismiss: (id: number) => void }) => {
  return (
    <div className="fixed top-6 right-6 z-[100] space-y-3">
      {toasts.map(toast => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
};
