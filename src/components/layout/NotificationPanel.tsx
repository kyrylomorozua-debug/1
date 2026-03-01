import { appStore } from '../../store/appStore';
import { Notification } from '../../domain/types';
import { Bell, Check, Package, ShoppingCart, CreditCard, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AppleButton from '../ui/AppleButton';

const formatTimeAgo = (timestamp: number) => {
  const now = Date.now();
  const seconds = Math.floor((now - timestamp) / 1000);
  if (seconds < 60) return `${seconds}с тому`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}хв тому`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}г тому`;
  const days = Math.floor(hours / 24);
  return `${days}д тому`;
};

const NotificationIcon = ({ type }: { type: Notification['type'] }) => {
  switch (type) {
    case 'order': return <ShoppingCart size={16} className="text-blue-500" />;
    case 'product': return <Package size={16} className="text-indigo-500" />;
    case 'payment': return <CreditCard size={16} className="text-emerald-500" />;
    default: return <Bell size={16} className="text-black/40" />;
  }
};

export default function NotificationPanel({ onClose }: { onClose: () => void }) {
  const notifications = appStore.getNotifications ? appStore.getNotifications() : [];
  const navigate = useNavigate();

  const handleNotificationClick = (n: Notification) => {
    if (appStore.markNotificationAsRead) appStore.markNotificationAsRead(n.id);
    if (n.entityId) {
      if (n.type === 'order') navigate(`/orders/${n.entityId}`);
      if (n.type === 'product') navigate(`/products/${n.entityId}`);
      if (n.type === 'payment') navigate(`/payments`); // Assuming payments list view
    }
    onClose();
  };

  return (
    <div className="absolute top-14 right-0 w-80 bg-white/80 backdrop-blur-xl border border-black/5 rounded-2xl shadow-xl animate-in fade-in slide-in-from-top-4">
      <div className="p-4 border-b border-black/5 flex justify-between items-center">
        <h3 className="font-semibold">Сповіщення</h3>
        <button onClick={onClose} className="p-1 text-black/30 hover:text-black/60"><X size={16}/></button>
      </div>
      <div className="max-h-96 overflow-y-auto custom-scrollbar">
        {notifications.length === 0 ? (
          <p className="text-center text-xs text-black/40 py-10">Немає нових сповіщень</p>
        ) : (
          notifications.map(n => (
            <div 
              key={n.id}
              onClick={() => handleNotificationClick(n)}
              className="flex items-start gap-3 p-3 border-b border-black/5 hover:bg-black/5 cursor-pointer transition-colors"
            >
              {!n.read && <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />}
              <div className={`shrink-0 mt-1.5 ${n.read ? 'ml-3' : ''}`}><NotificationIcon type={n.type} /></div>
              <div className="flex-1">
                <p className="text-xs font-medium">{n.title}</p>
                {n.message && <p className="text-[10px] text-black/60">{n.message}</p>}
                <p className="text-[10px] text-black/40 mt-1">{formatTimeAgo(n.createdAt)}</p>
              </div>
            </div>
          ))
        )}
      </div>
      <div className="p-2 bg-black/[0.02] border-t border-black/5 flex gap-2">
        <AppleButton variant="secondary" className="flex-1 text-xs" onClick={() => appStore.markAllNotificationsAsRead && appStore.markAllNotificationsAsRead()}>Позначити всі прочитаним</AppleButton>
        <AppleButton variant="secondary" className="flex-1 text-xs" onClick={() => appStore.clearNotifications && appStore.clearNotifications()}>Очистити</AppleButton>
      </div>
    </div>
  );
}
