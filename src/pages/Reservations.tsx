import React, { useState, useEffect, Fragment } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import { Box, ChevronDown, ChevronUp, Trash2, Edit2, AlertCircle } from 'lucide-react';
import { appStore } from '../store/appStore';
import { Product, Reservation } from '../domain/types';

interface AggregatedReserve {
  product: Product;
  totalReserved: number;
  reservations: Reservation[];
}

export default function Reservations() {
  const [aggregated, setAggregated] = useState<AggregatedReserve[]>([]);
  const [expandedSkus, setExpandedSkus] = useState<Set<string>>(new Set());
  const [showConfirm, setShowConfirm] = useState<{ id: string, sku: string } | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [prodRes, resRes] = await Promise.all([
          fetch('/api/products'),
          fetch('/api/reservations')
        ]);
        
        let products: Product[] = [];
        let activeReserves: Reservation[] = [];
        
        if (prodRes.ok) {
          const data = await prodRes.json();
          if (data.success) products = data.products;
        }
        
        if (resRes.ok) {
          const data = await resRes.json();
          if (data.success) {
            activeReserves = data.reservations.filter((r: Reservation) => r.status === 'active' || r.status === 'active_partial');
          }
        }
        
        const map = new Map<string, AggregatedReserve>();
        
        activeReserves.forEach(res => {
          if (!map.has(res.sku)) {
            const product = products.find(p => p.sku === res.sku);
            if (product) {
              map.set(res.sku, {
                product,
                totalReserved: 0,
                reservations: []
              });
            }
          }
          const entry = map.get(res.sku);
          if (entry) {
            entry.totalReserved += res.qtyReserved;
            entry.reservations.push(res);
          }
        });
        
        setAggregated(Array.from(map.values()));
      } catch (error) {
        console.error('Failed to fetch reservations data', error);
      }
    };

    fetchData();
  }, []);

  const toggleExpand = (sku: string) => {
    const next = new Set(expandedSkus);
    if (next.has(sku)) next.delete(sku);
    else next.add(sku);
    setExpandedSkus(next);
  };

  const handleRemove = (resId: string) => {
    appStore.removeReservation(resId);
    // Refresh
    window.location.reload();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Резерви</h1>
      </div>

      <AppleCard className="p-4">
        <DataTableShell headers={['', 'Товар', 'SKU', 'Резерв', 'На складі', 'Доступно']}>
          {aggregated.map(({ product, totalReserved, reservations }) => {
            const realReserved = appStore.getActiveReservedQty(product.id);
            const available = appStore.getAvailableQty(product.id);
            
            return (
              <Fragment key={product.sku}>
                <tr 
                  className="cursor-pointer hover:bg-black/[0.01]"
                  onClick={() => toggleExpand(product.sku)}
                >
                  <td className="w-10">
                    {expandedSkus.has(product.sku) ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </td>
                  <td className="font-medium">{product.name}</td>
                  <td className="text-xs text-black/40">{product.sku}</td>
                  <td className="font-bold text-blue-600">{realReserved}</td>
                  <td className="text-black/60">{product.inStockQty}</td>
                  <td className={`font-semibold ${available < 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                    {available}
                  </td>
                </tr>
                {expandedSkus.has(product.sku) && (
                  <tr>
                    <td colSpan={6} className="bg-black/[0.02] p-0">
                      <div className="px-10 py-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-black/30">Замовлення з цим резервом</p>
                        <div className="space-y-2">
                          {reservations.map(res => (
                            <div key={res.id} className="flex items-center justify-between bg-white p-3 rounded-xl border border-black/5 shadow-sm">
                              <div className="flex items-center gap-4">
                                <span className="text-sm font-bold text-black/40">#{res.orderId}</span>
                                <span className="text-sm font-medium">Кількість: {res.qtyReserved}</span>
                                {res.status === 'active_partial' && (
                                  <span className="text-[9px] bg-amber-100 text-amber-600 px-1.5 py-0.5 rounded font-bold uppercase">Частковий</span>
                                )}
                                <span className="text-[10px] text-black/30">{new Date(res.createdAt).toLocaleDateString('uk-UA')}</span>
                              </div>
                              <div className="flex gap-2">
                                <button 
                                  onClick={(e) => { 
                                    e.stopPropagation(); 
                                    if (window.confirm('Зняти цей резерв?')) handleRemove(res.id);
                                  }}
                                  className="p-2 rounded-full hover:bg-red-50 text-red-400 transition-colors"
                                  title="Зняти резерв"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {aggregated.length === 0 && (
            <tr>
              <td colSpan={6} className="text-center py-10 text-black/20">Активних резервів немає</td>
            </tr>
          )}
        </DataTableShell>
      </AppleCard>

      {showConfirm && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <AppleCard className="max-w-md w-full p-8 space-y-6 shadow-2xl">
            <div className="flex items-center gap-3 text-red-600">
              <AlertCircle size={24} />
              <h2 className="text-xl font-bold">Зняти резерв?</h2>
            </div>
            <p className="text-black/60">
              Ви знімаєте резерв <strong>{showConfirm.sku}</strong>. Товар знову стане доступним для інших замовлень.
            </p>
            <div className="flex gap-3 pt-4">
              <AppleButton className="flex-1 bg-red-600 hover:bg-red-700" onClick={() => handleRemove(showConfirm.id)}>Зняти резерв</AppleButton>
              <AppleButton variant="secondary" className="flex-1" onClick={() => setShowConfirm(null)}>Скасувати</AppleButton>
            </div>
          </AppleCard>
        </div>
      )}
    </div>
  );
}

