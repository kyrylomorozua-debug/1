import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { appStore } from '../store/appStore';
import { Customer } from '../domain/types';
import AppleCard from '../components/ui/AppleCard';
import { Search, Users, ChevronRight } from 'lucide-react';

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        const response = await fetch('/api/customers');
        if (response.ok) {
          const data = await response.json();
          if (data.success) setCustomers(data.customers);
        }
      } catch (error) {
        console.error('Failed to fetch customers', error);
      }
    };
    fetchCustomers();
  }, []);

  const filteredCustomers = customers.filter(c => {
    const q = search.toLowerCase();
    return (
      c.fullName.toLowerCase().includes(q) ||
      (c.phone && c.phone.includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Клієнти</h1>
      </div>

      <AppleCard className="p-0 overflow-hidden">
        <div className="p-4 border-b border-black/5 flex items-center gap-4 bg-black/[0.02]">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="Пошук за ім'ям, телефоном або email..." 
              className="w-full bg-white border border-black/10 rounded-xl py-2 pl-10 pr-4 text-sm focus:ring-2 focus:ring-[#0071E3]/20 outline-none transition-all"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-[10px] text-black/40 uppercase bg-black/[0.02] border-b border-black/5">
              <tr>
                <th className="px-4 py-3 font-bold tracking-wider">Клієнт</th>
                <th className="px-4 py-3 font-bold tracking-wider">Контакти</th>
                <th className="px-4 py-3 font-bold tracking-wider text-right">Замовлень</th>
                <th className="px-4 py-3 font-bold tracking-wider text-right">Сума (LTV)</th>
                <th className="px-4 py-3 font-bold tracking-wider text-right">Останнє замовлення</th>
                <th className="px-4 py-3 font-bold tracking-wider"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {filteredCustomers.map(customer => {
                // Use stats directly from API response (extended Customer type)
                const stats = {
                  ordersCount: (customer as any).ordersCount || 0,
                  totalRevenue: (customer as any).totalSpent || 0,
                  lastOrderDate: (customer as any).lastOrderAt || null
                };
                return (
                  <tr 
                    key={customer.id} 
                    className="hover:bg-black/[0.02] transition-colors cursor-pointer group"
                    onClick={() => navigate(`/customers/${customer.id}`)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#0071E3]/10 flex items-center justify-center text-[#0071E3]">
                          <Users size={14} />
                        </div>
                        <div className="font-medium">{customer.fullName}</div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <span>{customer.phone || '—'}</span>
                        <span className="text-xs text-black/40">{customer.email}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {stats.ordersCount}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {stats.totalRevenue.toLocaleString()} ₴
                    </td>
                    <td className="px-4 py-3 text-right text-black/60">
                      {stats.lastOrderDate ? new Date(stats.lastOrderDate).toLocaleDateString('uk-UA') : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <ChevronRight size={16} className="text-black/20 group-hover:text-black/60 transition-colors inline-block" />
                    </td>
                  </tr>
                );
              })}
              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-black/40">
                    Клієнтів не знайдено
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AppleCard>
    </div>
  );
}
