import { Bell, Search, ShieldAlert } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import { appStore } from '../../store/appStore';
import { UserRole } from '../../domain/types';
import NotificationPanel from './NotificationPanel';

export default function TopBar() {
  const [role, setRole] = useState<UserRole>(appStore.getCurrentUser().role);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    const unsubscribe = appStore.subscribe(() => {
      setRole(appStore.getCurrentUser().role);
      setUnreadCount(appStore.getNotifications().filter(n => !n.read).length);
    });
    setUnreadCount(appStore.getNotifications().filter(n => !n.read).length);
    return () => unsubscribe();
  }, []);

  const handleRoleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newRole = e.target.value as UserRole;
    appStore.setRole(newRole);
    // No reload needed, subscription will update state
  };
  return (
    <header className="h-16 border-b border-black/5 bg-white/80 backdrop-blur-md sticky top-0 z-10 px-6 flex items-center justify-between">
      <div className="flex-1 max-w-md">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
          <input 
            type="text" 
            placeholder="Пошук..." 
            className="w-full bg-black/5 border-none rounded-full py-2 pl-10 pr-4 text-sm focus:ring-2 focus:ring-[#0071E3]/20 outline-none transition-all"
          />
        </div>
      </div>
      
      <div className="flex items-center gap-4">
        {/* DEV ONLY ROLE SWITCHER */}
        <div className="flex items-center gap-2 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
          <ShieldAlert size={14} className="text-amber-600" />
          <select 
            value={role} 
            onChange={handleRoleChange}
            className="bg-transparent border-none text-xs font-bold text-amber-800 outline-none cursor-pointer uppercase tracking-wider"
          >
            <option value="admin">Admin</option>
            <option value="production">Production</option>
          </select>
        </div>

        <div className="relative">
          <button 
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-2 rounded-full hover:bg-black/5 transition-colors relative"
          >
            <Bell size={20} className="text-black/60" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
            )}
          </button>
          {showNotifications && <NotificationPanel onClose={() => setShowNotifications(false)} />}
        </div>
      </div>
    </header>
  );
}
