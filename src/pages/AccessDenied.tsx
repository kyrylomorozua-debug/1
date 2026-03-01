import React from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import { appStore } from '../store/appStore';

export default function AccessDenied() {
  const navigate = useNavigate();
  const user = appStore.getCurrentUser();

  const handleGoHome = () => {
    if (user.role === 'production') {
      navigate('/production');
    } else {
      navigate('/');
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <AppleCard className="p-8 max-w-md w-full text-center space-y-6">
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
          <ShieldAlert size={32} className="text-red-500" />
        </div>
        
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-gray-900">Недостатньо прав доступу</h1>
          <p className="text-sm text-gray-500">
            Ваша поточна роль (<span className="font-mono font-bold uppercase text-xs">{user.role}</span>) не дозволяє переглядати цю сторінку.
          </p>
        </div>

        <AppleButton onClick={handleGoHome} className="w-full justify-center">
          <ArrowLeft size={16} className="mr-2" />
          Перейти на головну
        </AppleButton>
      </AppleCard>
    </div>
  );
}
