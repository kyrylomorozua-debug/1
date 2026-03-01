import React, { useEffect, useState } from 'react';
import { Cloud, RefreshCw, AlertTriangle } from 'lucide-react';
import { appStore } from '../../store/appStore';
import AppleCard from './AppleCard';
import AppleButton from './AppleButton';

export default function ServerStatusBanner() {
  const [isReady, setIsReady] = useState(appStore.isServerReady());
  const [isWarming, setIsWarming] = useState(appStore.getServerWarming());
  const [error, setError] = useState(appStore.getLastWarmupError());

  useEffect(() => {
    const unsubscribe = appStore.subscribe(() => {
      setIsReady(appStore.isServerReady());
      setIsWarming(appStore.getServerWarming());
      setError(appStore.getLastWarmupError());
    });
    return () => unsubscribe();
  }, []);

  if (isReady) return null;

  return (
    <div className="mb-6">
      <AppleCard className={`p-4 flex items-center justify-between ${error ? 'bg-red-50 border-red-100' : 'bg-blue-50 border-blue-100'}`}>
        <div className="flex items-center gap-3">
          {error ? (
            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600">
              <AlertTriangle size={20} />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 animate-pulse">
              <Cloud size={20} />
            </div>
          )}
          
          <div>
            <h3 className={`text-sm font-bold ${error ? 'text-red-900' : 'text-blue-900'}`}>
              {error ? 'Сервер не відповідає' : 'Підключення до сервера...'}
            </h3>
            <p className={`text-xs ${error ? 'text-red-700' : 'text-blue-700'}`}>
              {error ? 'Спробуйте ще раз або перевірте з\'єднання.' : 'Прогріваємо сервер, зачекайте кілька секунд.'}
            </p>
          </div>
        </div>

        {error && (
          <AppleButton 
            onClick={() => appStore.checkServerHealth()} 
            className="flex items-center gap-2"
          >
            <RefreshCw size={14} />
            <span>Спробувати ще</span>
          </AppleButton>
        )}
      </AppleCard>
    </div>
  );
}
