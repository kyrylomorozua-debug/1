import React, { useState, useMemo } from 'react';
import { appStore } from '../store/appStore';
import AppleCard from '../components/ui/AppleCard';
import DataTableShell from '../components/ui/DataTableShell';
import { Calendar, TrendingUp, CreditCard, ShoppingBag, ChevronRight, XCircle, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function SalesReport() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const handlePreset = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);
    
    setToDate(end.toISOString().split('T')[0]);
    setFromDate(start.toISOString().split('T')[0]);
  };

  const handleThisMonth = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    setFromDate(start.toISOString().split('T')[0]);
    setToDate(end.toISOString().split('T')[0]);
  };

  const report = useMemo(() => {
    return appStore.getSalesReport({ fromDate, toDate });
  }, [fromDate, toDate]);

  const dailySales = useMemo(() => {
    return appStore.getSalesByDay({ fromDate, toDate });
  }, [fromDate, toDate]);

  const { totals, orders } = report;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Звіт з продажів</h1>
      </div>

      {/* Filters */}
      <AppleCard className="p-4 flex flex-col md:flex-row items-start md:items-center gap-4">
        <div className="flex items-center gap-2">
          <Calendar size={20} className="text-black/40" />
          <span className="text-sm font-medium">Період:</span>
        </div>
        
        <div className="flex items-center gap-2">
          <input 
            type="date" 
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none"
          />
          <span className="text-black/40">—</span>
          <input 
            type="date" 
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="bg-black/5 border-none rounded-lg px-3 py-1.5 text-sm outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 md:ml-auto">
          <button onClick={() => handlePreset(0)} className="px-3 py-1.5 rounded-full bg-black/5 hover:bg-black/10 text-xs font-medium transition-colors">Сьогодні</button>
          <button onClick={() => handlePreset(7)} className="px-3 py-1.5 rounded-full bg-black/5 hover:bg-black/10 text-xs font-medium transition-colors">7 днів</button>
          <button onClick={() => handlePreset(30)} className="px-3 py-1.5 rounded-full bg-black/5 hover:bg-black/10 text-xs font-medium transition-colors">30 днів</button>
          <button onClick={handleThisMonth} className="px-3 py-1.5 rounded-full bg-black/5 hover:bg-black/10 text-xs font-medium transition-colors">Цей місяць</button>
          {(fromDate || toDate) && (
            <button onClick={() => { setFromDate(''); setToDate(''); }} className="px-3 py-1.5 rounded-full bg-red-50 text-red-600 hover:bg-red-100 text-xs font-medium transition-colors">Скинути</button>
          )}
        </div>
      </AppleCard>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <AppleCard className="p-4 flex flex-col items-center justify-center text-center">
          <ShoppingBag size={24} className="text-[#0071E3] mb-2" />
          <div className="text-3xl font-bold">{totals.ordersCount}</div>
          <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mt-1">Замовлень</div>
          <div className="flex gap-2 mt-2 text-[10px] font-medium">
            <span className="text-emerald-600 flex items-center gap-0.5"><CheckCircle2 size={10}/> {totals.completedCount}</span>
            <span className="text-red-500 flex items-center gap-0.5"><XCircle size={10}/> {totals.canceledCount}</span>
          </div>
        </AppleCard>
        
        <AppleCard className="p-4 flex flex-col items-center justify-center text-center">
          <TrendingUp size={24} className="text-[#34C759] mb-2" />
          <div className="text-3xl font-bold">{totals.totalRevenue.toLocaleString()} ₴</div>
          <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mt-1">Дохід (без доставки)</div>
        </AppleCard>
        
        <AppleCard className="p-4 flex flex-col items-center justify-center text-center">
          <CreditCard size={24} className="text-[#FF9500] mb-2" />
          <div className="text-3xl font-bold">{totals.paidAmount.toLocaleString()} ₴</div>
          <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mt-1">Оплачено</div>
          <div className="mt-2 text-[10px] font-medium text-black/40">
            Борг: {Math.max(0, totals.totalRevenue - totals.paidAmount).toLocaleString()} ₴
          </div>
        </AppleCard>
        
        <AppleCard className="p-4 flex flex-col items-center justify-center text-center">
          <div className="w-6 h-6 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center mb-2">
            <span className="font-bold text-xs">₴</span>
          </div>
          <div className="text-3xl font-bold">{totals.averageCheck.toLocaleString()} ₴</div>
          <div className="text-[10px] text-black/40 uppercase font-bold tracking-wider mt-1">Середній чек</div>
        </AppleCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Orders Table */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-lg font-semibold px-2">Замовлення за період</h2>
          <AppleCard className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[10px] text-black/40 uppercase bg-black/[0.02] border-b border-black/5">
                  <tr>
                    <th className="px-4 py-3 font-bold tracking-wider">ID</th>
                    <th className="px-4 py-3 font-bold tracking-wider">Дата</th>
                    <th className="px-4 py-3 font-bold tracking-wider">Клієнт</th>
                    <th className="px-4 py-3 font-bold tracking-wider">Статус</th>
                    <th className="px-4 py-3 font-bold tracking-wider text-right">Сума</th>
                    <th className="px-4 py-3 font-bold tracking-wider text-center">Оплата</th>
                    <th className="px-4 py-3 font-bold tracking-wider"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {orders.map(order => {
                    const total = order.items.reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
                    const paid = appStore.getOrderPaidAmount(order.id);
                    const isPaid = paid >= total && total > 0;
                    const isPartial = paid > 0 && paid < total;
                    
                    return (
                      <tr key={order.id} className="hover:bg-black/[0.02] transition-colors group">
                        <td className="px-4 py-3 font-medium">#{order.id}</td>
                        <td className="px-4 py-3 text-black/60">{new Date(order.createdAt).toLocaleDateString('uk-UA')}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-medium">{order.customer.name}</span>
                            <span className="text-[10px] text-black/40">{order.customer.phone}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-black/5">
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{total.toLocaleString()} ₴</td>
                        <td className="px-4 py-3 text-center">
                          {isPaid ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-600">Оплачено</span>
                          ) : isPartial ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-600">Частково</span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-100 text-red-600">Неоплачено</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link to={`/orders/${order.id}`} className="inline-block p-1 rounded hover:bg-black/5">
                            <ChevronRight size={16} className="text-black/20 group-hover:text-black/60 transition-colors" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-black/40">
                        Замовлень за обраний період не знайдено
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </AppleCard>
        </div>

        {/* Daily Breakdown */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold px-2">По днях</h2>
          <AppleCard className="p-0 overflow-hidden">
            <div className="overflow-x-auto max-h-[600px] custom-scrollbar">
              <table className="w-full text-sm text-left">
                <thead className="text-[10px] text-black/40 uppercase bg-black/[0.02] border-b border-black/5 sticky top-0">
                  <tr>
                    <th className="px-4 py-3 font-bold tracking-wider">Дата</th>
                    <th className="px-4 py-3 font-bold tracking-wider text-center">Замовлень</th>
                    <th className="px-4 py-3 font-bold tracking-wider text-right">Дохід</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {dailySales.map(day => (
                    <tr key={day.date} className="hover:bg-black/[0.02] transition-colors">
                      <td className="px-4 py-3 font-medium">{new Date(day.date).toLocaleDateString('uk-UA')}</td>
                      <td className="px-4 py-3 text-center">{day.ordersCount}</td>
                      <td className="px-4 py-3 text-right font-medium text-[#34C759]">{day.totalRevenue.toLocaleString()} ₴</td>
                    </tr>
                  ))}
                  {dailySales.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-black/40">
                        Немає даних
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
