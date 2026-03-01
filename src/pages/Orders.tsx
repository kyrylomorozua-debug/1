import { useState, useEffect } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import ClickableRow from '../components/ui/ClickableRow';
import { Search, Filter, Columns, Box } from 'lucide-react';
import { appStore } from '../store/appStore';
import { Order, Reservation } from '../domain/types';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

const statusColors: Record<string, string> = {
  'Нове': 'bg-amber-100 text-amber-600',
  'В роботі': 'bg-blue-100 text-blue-600',
  'На виробництві': 'bg-orange-100 text-orange-600',
  'Готово до відправки': 'bg-indigo-100 text-indigo-600',
  'Відправлено': 'bg-purple-100 text-purple-600',
  'Завершено': 'bg-emerald-100 text-emerald-600',
  'Скасовано': 'bg-red-100 text-red-600',
};

function OrdersContent() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [ordersRes, resRes] = await Promise.all([
          fetch('/api/orders'),
          fetch('/api/reservations')
        ]);
        
        if (ordersRes.ok) {
          const data = await ordersRes.json();
          if (data.success) setOrders(data.orders);
        }
        
        if (resRes.ok) {
          const data = await resRes.json();
          if (data.success) setReservations(data.reservations);
        }
      } catch (error) {
        console.error('Failed to fetch orders/reservations', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 25;

  const safeOrders = orders.map(o => ({
    ...o,
    customer: o.customer || { name: '—', phone: '', email: '', city: '' },
    items: o.items || [],
    createdAt: o.createdAt || o.date_created || new Date().toISOString()
  }));

  const filteredOrders = safeOrders.filter(o => 
    o.id.toString().includes(search) || 
    (o.customer.name || '').toLowerCase().includes(search.toLowerCase()) ||
    (o.customer.phone || '').includes(search) ||
    (o.customer.city || '').toLowerCase().includes(search.toLowerCase())
  ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const getOrderTotal = (order: Order) => {
    return order.items.reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
  };

  const getPaymentBadge = (order: Order) => {
    const total = getOrderTotal(order);
    const paid = appStore.getOrderPaidAmount(order.id);
    
    if (paid === 0) return { label: 'Не оплачено', color: 'bg-red-100 text-red-600', paid, total };
    if (paid < total) return { label: 'Частково', color: 'bg-amber-100 text-amber-600', paid, total };
    return { label: 'Оплачено', color: 'bg-emerald-100 text-emerald-600', paid, total };
  };

  const getOrderReservesCount = (orderId: number) => {
    return reservations.filter(r => r.orderId === orderId && (r.status === 'active' || r.status === 'active_partial')).length;
  };

  const hasStockProblem = (order: Order) => {
    const orderReserves = reservations.filter(r => r.orderId === order.id);
    const isPartial = orderReserves.some(r => r.status === 'active_partial');
    const insufficient = order.items.some(item => {
      const res = orderReserves.find(r => r.productId === item.productId && (r.status === 'active' || r.status === 'active_partial'));
      return !res || res.qtyReserved < item.qty;
    });
    return isPartial || insufficient;
  };

  if (isLoading) {
    return <div className="p-10 text-center">Завантаження...</div>;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Замовлення</h1>
        <AppleButton>Нове замовлення</AppleButton>
      </div>

      <AppleCard className="p-4">
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="Пошук: ID, клієнт, телефон, місто, SKU…" 
              className="w-full bg-black/5 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <AppleButton variant="secondary" className="flex items-center gap-2">
              <Columns size={16} />
              <span>Обрати стовпчики</span>
            </AppleButton>
            <AppleButton variant="secondary" className="flex items-center gap-2">
              <Filter size={16} />
              <span>Фільтри</span>
            </AppleButton>
          </div>
        </div>

        <DataTableShell headers={['ID', 'Покупець', 'Час', 'Джерело', 'Статус', 'Оплата', 'Сума (без доставки)']}>
          {paginatedOrders.map((order) => {
            const reservesCount = getOrderReservesCount(order.id);
            const stockProblem = hasStockProblem(order);
            const payment = getPaymentBadge(order);
            return (
              <ClickableRow key={order.id} href={`/orders/${order.id}`}>
                <td className="font-medium text-black/40">#{order.id}</td>
                <td className="font-medium">
                  <div className="flex flex-col">
                    <span>{order.customer.name}</span>
                    <span className="text-[10px] text-black/40">{order.customer.phone}</span>
                  </div>
                </td>
                <td className="text-black/60 text-xs">
                  {new Date(order.createdAt).toLocaleString('uk-UA', { 
                    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' 
                  })}
                </td>
                <td>
                  <span className="px-2 py-1 rounded-md bg-black/5 text-[10px] font-bold uppercase tracking-wider">
                    {order.source}
                  </span>
                </td>
                <td>
                  <div className="flex flex-col gap-1">
                    <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-center ${statusColors[order.status] || 'bg-gray-100 text-gray-600'}`}>
                      {order.status}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {reservesCount > 0 && (
                        <span className="flex items-center gap-1 text-[9px] text-blue-500 font-bold uppercase px-1">
                          <Box size={10} />
                          Резерв: {reservesCount}
                        </span>
                      )}
                      {stockProblem && order.status !== 'Скасовано' && order.status !== 'Завершено' && (
                        <span className="flex items-center gap-1 text-[9px] text-red-500 font-bold uppercase px-1">
                          ⚠️ Проблема зі складом
                        </span>
                      )}
                      {order.deliveryStatus && (
                        <span className="flex items-center gap-1 text-[9px] text-emerald-600 font-bold uppercase px-1 bg-emerald-50 rounded">
                          🚚 {order.deliveryStatus}
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <div className="flex flex-col gap-1">
                    <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-center ${payment.color}`}>
                      {payment.label}
                    </span>
                    <span className="text-[9px] text-black/40 text-center">
                      {payment.paid} / {payment.total}
                    </span>
                  </div>
                </td>
                <td className="font-semibold">{getOrderTotal(order)} грн</td>
              </ClickableRow>
            );
          })}
          {paginatedOrders.length === 0 && (
            <tr>
              <td colSpan={7} className="text-center py-10 text-black/20">Замовлень не знайдено</td>
            </tr>
          )}
        </DataTableShell>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-6">
            <button 
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => p - 1)}
              className="px-3 py-1.5 rounded-lg bg-black/5 text-xs font-bold uppercase disabled:opacity-30"
            >
              Назад
            </button>
            <span className="text-xs font-medium text-black/40">
              Сторінка {currentPage} з {totalPages}
            </span>
            <button 
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(p => p + 1)}
              className="px-3 py-1.5 rounded-lg bg-black/5 text-xs font-bold uppercase disabled:opacity-30"
            >
              Вперед
            </button>
          </div>
        )}
      </AppleCard>
    </div>
  );
}

export default function Orders() {
  return (
    <ErrorBoundary>
      <OrdersContent />
    </ErrorBoundary>
  );
}
