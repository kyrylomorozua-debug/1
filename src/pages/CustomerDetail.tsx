import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { appStore } from '../store/appStore';
import { Customer, Order } from '../domain/types';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import { ArrowLeft, User, Phone, Mail, MapPin, Instagram, FileText, ShoppingBag, CreditCard, Calendar, ChevronRight } from 'lucide-react';

export default function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState({ ordersCount: 0, totalRevenue: 0, paidAmount: 0, lastOrderDate: null as string | null });
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<Customer>>({});

  // NP Search State
  const [cityQueryInput, setCityQueryInput] = useState('');
  const [cityResults, setCityResults] = useState<any[]>([]);
  const [warehouseSearch, setWarehouseSearch] = useState('');
  const [isWarehouseDropdownOpen, setIsWarehouseDropdownOpen] = useState(false);
  const [warehouseResults, setWarehouseResults] = useState<any[]>([]);

  useEffect(() => {
    if (customer) {
      setCityQueryInput(customer.npCityName || customer.city || '');
      setWarehouseSearch(customer.npWarehouseName || '');
    }
  }, [customer]);

  // City Search
  useEffect(() => {
    if (isEditing && cityQueryInput.length >= 2) {
      const timer = setTimeout(async () => {
        try {
          const results = await appStore.searchNPCities(cityQueryInput);
          setCityResults(results);
        } catch (e) {
          console.error(e);
        }
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setCityResults([]);
    }
  }, [cityQueryInput, isEditing]);

  // Warehouse Search
  useEffect(() => {
    if (isEditing && editForm.npCityRef && isWarehouseDropdownOpen) {
      const timer = setTimeout(async () => {
        try {
          const results = await appStore.searchNPWarehouses(editForm.npCityRef!, 'all', warehouseSearch);
          setWarehouseResults(results);
        } catch (e) {
          console.error(e);
        }
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setWarehouseResults([]);
    }
  }, [warehouseSearch, editForm.npCityRef, isWarehouseDropdownOpen, isEditing]);

  const loadData = async () => {
    if (!id) return;
    try {
      // 1. Fetch customer with stats
      const resCustomer = await fetch(`/api/customers/${id}`);
      if (resCustomer.ok) {
        const data = await resCustomer.json();
        if (data.success) {
          setCustomer(data.customer);
          setEditForm(data.customer);
          
          // Use stats from API
          setStats({
            ordersCount: data.customer.ordersCount || 0,
            totalRevenue: data.customer.totalSpent || 0,
            paidAmount: 0, // API doesn't return paidAmount yet, keep 0 or implement if needed
            lastOrderDate: data.customer.lastOrderAt || null
          });
        }
      }

      // 2. Fetch all orders and filter (as requested to avoid new endpoint)
      const resOrders = await fetch('/api/orders');
      if (resOrders.ok) {
        const data = await resOrders.json();
        if (data.success && Array.isArray(data.orders)) {
          const customerOrders = data.orders
            .filter((o: Order) => o.customerId === id)
            .sort((a: Order, b: Order) => {
              const dateA = a.createdAt || (a as any).date_created || '';
              const dateB = b.createdAt || (b as any).date_created || '';
              return dateB.localeCompare(dateA);
            });
          setOrders(customerOrders);
        }
      }
    } catch (error) {
      console.error('Failed to load customer data', error);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  if (!customer) {
    return <div className="p-10 text-center text-black/40">Клієнта не знайдено</div>;
  }

  const handleSave = async () => {
    if (!editForm.fullName) return alert('Ім\'я обов\'язкове');
    
    try {
       const res = await fetch(`/api/customers/${customer!.id}`, {
         method: 'PATCH',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify(editForm)
       });
       if (res.ok) {
         setIsEditing(false);
         loadData();
       } else {
         alert('Error saving customer');
       }
    } catch (e) {
      console.error(e);
      alert('Error saving customer');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => navigate(location.state?.rootFrom || location.state?.from || '/customers')}
          className="p-2 hover:bg-black/5 rounded-full transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{customer.fullName}</h1>
          <p className="text-sm text-black/40">Клієнт з {new Date(customer.createdAt).toLocaleDateString('uk-UA')}</p>
        </div>
        <div className="flex-1" />
        {isEditing ? (
          <div className="flex gap-2">
            <AppleButton variant="secondary" onClick={() => { setIsEditing(false); setEditForm(customer); }}>Скасувати</AppleButton>
            <AppleButton onClick={handleSave}>Зберегти</AppleButton>
          </div>
        ) : (
          <AppleButton variant="secondary" onClick={() => setIsEditing(true)}>Редагувати</AppleButton>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Info & Stats */}
        <div className="space-y-6 md:col-span-1">
          <AppleCard className="p-6 space-y-6">
            <div className="flex items-center gap-3 border-b border-black/5 pb-4">
              <div className="w-12 h-12 rounded-full bg-[#0071E3]/10 flex items-center justify-center text-[#0071E3]">
                <User size={24} />
              </div>
              <div>
                <h2 className="font-semibold">{customer.fullName}</h2>
                <p className="text-xs text-black/40">ID: {customer.id}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Phone size={16} className="text-black/40 mt-0.5" />
                <div className="flex-1">
                  <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Телефон</div>
                  {isEditing ? (
                    <input type="text" value={editForm.phone || ''} onChange={e => setEditForm({...editForm, phone: e.target.value})} className="w-full bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none" />
                  ) : (
                    <div className="text-sm">{customer.phone || '—'}</div>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail size={16} className="text-black/40 mt-0.5" />
                <div className="flex-1">
                  <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Email</div>
                  {isEditing ? (
                    <input type="email" value={editForm.email || ''} onChange={e => setEditForm({...editForm, email: e.target.value})} className="w-full bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none" />
                  ) : (
                    <div className="text-sm">{customer.email || '—'}</div>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3 relative">
                <MapPin size={16} className="text-black/40 mt-0.5" />
                <div className="flex-1">
                  <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Місто</div>
                  {isEditing ? (
                    <div className="relative">
                      <input 
                        type="text" 
                        value={cityQueryInput} 
                        onChange={e => {
                          setCityQueryInput(e.target.value);
                          if (editForm.npCityName && e.target.value !== editForm.npCityName) {
                            setEditForm(prev => ({...prev, npCityRef: '', npCityName: '', city: '', npWarehouseRef: '', npWarehouseName: ''}));
                          }
                        }} 
                        onFocus={() => {
                          if (cityQueryInput.length >= 2) {
                            appStore.searchNPCities(cityQueryInput).then(setCityResults);
                          }
                        }}
                        className="w-full bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-black/5" 
                        placeholder="Введіть місто..."
                      />
                      {cityResults.length > 0 && cityQueryInput !== editForm.npCityName && (
                        <div className="absolute z-50 w-full bg-white shadow-xl rounded-lg mt-1 max-h-60 overflow-y-auto border border-black/10 custom-scrollbar">
                          {cityResults.map((city: any) => (
                            <button 
                              key={city.Ref} 
                              className="w-full text-left px-3 py-2 hover:bg-black/5 cursor-pointer text-sm transition-colors"
                              onClick={() => {
                                setEditForm(prev => ({...prev, npCityRef: city.Ref, npCityName: city.Description, city: city.Description, npWarehouseRef: '', npWarehouseName: ''}));
                                setCityQueryInput(city.Description);
                                setCityResults([]);
                                setWarehouseSearch('');
                              }}
                            >
                              {city.Description}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm">{customer.npCityName || customer.city || '—'}</div>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3 relative">
                <MapPin size={16} className="text-black/40 mt-0.5" />
                <div className="flex-1">
                  <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Відділення НП</div>
                  {isEditing ? (
                    <div className="relative">
                      <input 
                        type="text" 
                        value={warehouseSearch} 
                        onFocus={() => setIsWarehouseDropdownOpen(true)}
                        onBlur={() => setTimeout(() => setIsWarehouseDropdownOpen(false), 200)}
                        onChange={e => { setWarehouseSearch(e.target.value); setIsWarehouseDropdownOpen(true); }}
                        className="w-full bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-black/5" 
                        placeholder={editForm.npCityRef ? "Введіть номер або назву..." : "Спочатку виберіть місто"}
                        disabled={!editForm.npCityRef}
                      />
                      {isWarehouseDropdownOpen && warehouseResults.length > 0 && (
                        <div className="absolute z-50 w-full bg-white shadow-xl rounded-lg mt-1 max-h-60 overflow-y-auto border border-black/10 custom-scrollbar">
                          {warehouseResults.map((w: any) => (
                            <button 
                              key={w.Ref} 
                              className="w-full text-left px-3 py-2 hover:bg-black/5 cursor-pointer text-sm transition-colors"
                              onClick={() => {
                                setEditForm(prev => ({...prev, npWarehouseRef: w.Ref, npWarehouseName: w.Description}));
                                setWarehouseSearch(w.Description);
                                setIsWarehouseDropdownOpen(false);
                              }}
                            >
                              {w.Description}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm">{customer.npWarehouseName || '—'}</div>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Instagram size={16} className="text-black/40 mt-0.5" />
                <div className="flex-1">
                  <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Instagram</div>
                  {isEditing ? (
                    <input type="text" value={editForm.instagram || ''} onChange={e => setEditForm({...editForm, instagram: e.target.value})} className="w-full bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none" />
                  ) : (
                    <div className="text-sm">{customer.instagram || '—'}</div>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <FileText size={16} className="text-black/40 mt-0.5" />
                <div className="flex-1">
                  <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Нотатки</div>
                  {isEditing ? (
                    <textarea value={editForm.notes || ''} onChange={e => setEditForm({...editForm, notes: e.target.value})} className="w-full bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none min-h-[80px]" />
                  ) : (
                    <div className="text-sm whitespace-pre-wrap">{customer.notes || '—'}</div>
                  )}
                </div>
              </div>
            </div>
          </AppleCard>

          <div className="grid grid-cols-2 gap-4">
            <AppleCard className="p-4 flex flex-col items-center justify-center text-center">
              <ShoppingBag size={20} className="text-[#0071E3] mb-2" />
              <div className="text-2xl font-bold">{stats.ordersCount}</div>
              <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mt-1">Замовлень</div>
            </AppleCard>
            <AppleCard className="p-4 flex flex-col items-center justify-center text-center">
              <CreditCard size={20} className="text-[#34C759] mb-2" />
              <div className="text-2xl font-bold">{stats.totalRevenue.toLocaleString()} ₴</div>
              <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mt-1">LTV (Сума)</div>
            </AppleCard>
            <AppleCard className="p-4 flex flex-col items-center justify-center text-center col-span-2">
              <Calendar size={20} className="text-[#FF9500] mb-2" />
              <div className="text-lg font-bold">{stats.lastOrderDate ? new Date(stats.lastOrderDate).toLocaleDateString('uk-UA') : '—'}</div>
              <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mt-1">Останнє замовлення</div>
            </AppleCard>
          </div>
        </div>

        {/* Right Column: Order History */}
        <div className="md:col-span-2 space-y-6">
          <AppleCard className="p-0 overflow-hidden">
            <div className="p-4 border-b border-black/5 bg-black/[0.02]">
              <h2 className="font-semibold">Історія замовлень</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[10px] text-black/40 uppercase bg-black/[0.02] border-b border-black/5">
                  <tr>
                    <th className="px-4 py-3 font-bold tracking-wider">ID</th>
                    <th className="px-4 py-3 font-bold tracking-wider">Дата</th>
                    <th className="px-4 py-3 font-bold tracking-wider">Статус</th>
                    <th className="px-4 py-3 font-bold tracking-wider text-right">Сума</th>
                    <th className="px-4 py-3 font-bold tracking-wider"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {orders.map(order => {
                    const total = (order.items || []).reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
                    const orderDate = new Date(order.createdAt || (order as any).date_created || (order as any).date_created_gmt || Date.now()).toLocaleDateString('uk-UA');
                    return (
                      <tr 
                        key={order.id} 
                        className="hover:bg-black/[0.02] transition-colors cursor-pointer group"
                        onClick={() => navigate(`/orders/${order.id}`, { state: { from: location.pathname + location.search, rootFrom: location.state?.rootFrom || location.state?.from } })}
                      >
                        <td className="px-4 py-3 font-medium">#{order.id}</td>
                        <td className="px-4 py-3 text-black/60">{orderDate}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-black/5">
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{total.toLocaleString()} ₴</td>
                        <td className="px-4 py-3 text-right">
                          <ChevronRight size={16} className="text-black/20 group-hover:text-black/60 transition-colors inline-block" />
                        </td>
                      </tr>
                    );
                  })}
                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-black/40">
                        Немає замовлень
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </AppleCard>
        </div>
      </div>
    </div>
  );
}
