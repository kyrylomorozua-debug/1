import { Link, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { appStore } from '../../store/appStore';
import { 
  Package, 
  ShoppingCart, 
  Users, 
  BarChart3, 
  CreditCard, 
  Settings, 
  Warehouse, 
  ClipboardList, 
  ArrowLeftRight,
  Factory
} from 'lucide-react';

const navItems = [
  { label: 'Товари', path: '/products', icon: Package },
  { label: 'Замовлення', path: '/', icon: ShoppingCart },
  { label: 'Матеріали', path: '/materials', icon: Package },
  { label: 'Надходження матеріалів', path: '/material-receipts', icon: ClipboardList },
  { label: 'Виробництво', path: '/production', icon: Factory },
  { label: 'Клієнти', path: '/customers', icon: Users },
  { label: 'Звіт з продажів', path: '/reports/sales', icon: BarChart3 },
  { label: 'Платежі (FOP)', path: '/payments', icon: CreditCard },
  { label: 'Plata by Mono', path: '/mono-acquiring', icon: CreditCard },
  { label: 'Налаштування', path: '/settings', icon: Settings },
  { label: 'Склад', path: '/warehouse', icon: Warehouse },
  { label: 'Резерви', path: '/warehouse/reservations', icon: ClipboardList },
  { label: 'Інвентаризація', path: '/inventory', icon: ClipboardList },
  { label: 'Рух товару', path: '/stock-movement', icon: ArrowLeftRight },
];

export default function Sidebar() {
  const location = useLocation();
  const [user, setUser] = useState(appStore.getCurrentUser());

  useEffect(() => {
    const unsubscribe = appStore.subscribe(() => {
      setUser(appStore.getCurrentUser());
    });
    return () => unsubscribe();
  }, []);

  const visibleItems = navItems.filter(item => {
    if (user.role === 'production') {
      return item.path.startsWith('/production') || item.path === '/materials' || item.path === '/material-receipts';
    }
    return true;
  });

  return (
    <aside className="w-64 bg-white border-r border-black/5 p-6 flex flex-col h-screen sticky top-0">
      <div className="mb-10 px-2">
        <h1 className="text-xl font-bold tracking-tight">CRM Admin</h1>
      </div>
      
      <nav className="flex-1 space-y-1">
        {visibleItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl transition-all ${
                isActive 
                  ? 'bg-black/5 text-black font-medium' 
                  : 'text-black/40 hover:bg-black/5 hover:text-black'
              }`}
            >
              <Icon size={18} />
              <span className="text-sm">{item.label}</span>
            </Link>
          );
        })}
      </nav>
      
      <div className="mt-auto pt-6 border-t border-black/5 px-2">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-black/5 flex items-center justify-center text-xs font-medium">
            {user.name.substring(0, 2).toUpperCase()}
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-medium">{user.name}</span>
            <span className="text-[10px] text-black/40 uppercase font-bold">{user.role}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
