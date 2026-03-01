import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import { Factory, Search, CheckSquare, Square, Printer, Package, AlertCircle } from 'lucide-react';
import { appStore } from '../store/appStore';
import { ProductionOrder, Worker, ProductionStatus, Product } from '../domain/types';

export default function ProductionList() {
  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showMaterialsModal, setShowMaterialsModal] = useState(false);
  const [aggregatedMaterials, setAggregatedMaterials] = useState<{materialId: string, qty: number}[]>([]);

  useEffect(() => {
    refresh();
  }, []);

  const refresh = async () => {
    const prods = await appStore.getProductionOrders();
    setProductionOrders(prods);
    setWorkers(appStore.getWorkers());
    const productsRes = await fetch('/api/products');
    const productsData = await productsRes.json();
    if (productsData.success) setProducts(productsData.products);
  };

  const filteredOrders = productionOrders.filter(o => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      const matchId = o.id.toLowerCase().includes(q);
      const matchOrderId = o.orderId.toString().includes(q);
      const product = products.find(p => p.id === o.productId);
      const matchName = product?.name.toLowerCase().includes(q);
      const matchSku = product?.sku.toLowerCase().includes(q);
      if (!matchId && !matchOrderId && !matchName && !matchSku) return false;
    }
    return true;
  });

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredOrders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredOrders.map(o => o.id));
    }
  };

  const handleBulkInProgress = async () => {
    if (selectedIds.length === 0) return;
    const result = await appStore.bulkSetProductionStatus(selectedIds, 'В роботі');
    if (result.success) {
      setSelectedIds([]);
      refresh();
    } else {
      alert(result.message);
    }
  };

  const handlePrepareMaterials = () => {
    if (selectedIds.length === 0) return;
    const selected = productionOrders.filter(o => selectedIds.includes(o.id));
    const aggregation: Record<string, number> = {};
    
    selected.forEach(order => {
      if (order.specification) {
        order.specification.forEach(item => {
          aggregation[item.materialId] = (aggregation[item.materialId] || 0) + (item.qty * order.qty);
        });
      }
    });

    setAggregatedMaterials(Object.entries(aggregation).map(([id, qty]) => ({ materialId: id, qty })));
    setShowMaterialsModal(true);
  };

  const handlePrintOrders = () => {
    if (selectedIds.length === 0) return;
    window.print(); // Simple print for now, or we could generate a PDF
  };

  const statusColors: Record<string, string> = {
    'Нове': 'bg-gray-100 text-gray-600',
    'В роботі': 'bg-blue-100 text-blue-600',
    'Вироблено': 'bg-emerald-100 text-emerald-600',
    'Скасовано': 'bg-red-100 text-red-600',
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 flex items-center justify-center">
            <Factory size={20} className="text-indigo-500" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Виробництво</h1>
        </div>
      </div>

      <AppleCard className="p-4">
        <div className="flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/40" />
            <input 
              type="text" 
              placeholder="Пошук за ID, замовленням, SKU..." 
              className="w-full pl-9 pr-4 py-2 bg-black/5 border-none rounded-xl text-sm outline-none focus:ring-2 focus:ring-black/5 transition-all"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <select 
              className="bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none font-medium flex-1 md:flex-none"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Всі статуси</option>
              <option value="Нове">Нове</option>
              <option value="В роботі">В роботі</option>
              <option value="Вироблено">Вироблено</option>
              <option value="Скасовано">Скасовано</option>
            </select>
            
            {selectedIds.length > 0 && (
              <div className="flex gap-2 animate-in fade-in slide-in-from-right-4">
                <AppleButton onClick={handleBulkInProgress} className="text-xs py-2 px-3 whitespace-nowrap">
                  Взяти в роботу ({selectedIds.length})
                </AppleButton>
                <AppleButton variant="secondary" onClick={handlePrepareMaterials} className="text-xs py-2 px-3 whitespace-nowrap">
                  Матеріали
                </AppleButton>
                <AppleButton variant="secondary" onClick={handlePrintOrders} className="text-xs py-2 px-3 whitespace-nowrap">
                  <Printer size={14} />
                </AppleButton>
              </div>
            )}
          </div>
        </div>
      </AppleCard>

      <AppleCard className="overflow-hidden">
        <DataTableShell headers={[
          <button onClick={toggleSelectAll} className="p-1 hover:bg-black/5 rounded transition-colors">
            {selectedIds.length === filteredOrders.length && filteredOrders.length > 0 ? <CheckSquare size={16} /> : <Square size={16} />}
          </button>,
          'ID', 'Замовлення', 'Статус', 'Майстер', 'Товар', 'К-сть', 'Створено'
        ]}>
          {filteredOrders.map(prod => {
            const product = products.find(p => p.id === prod.productId);
            const worker = workers.find(w => w.id === prod.assigneeId);
            return (
              <tr key={prod.id} className={`hover:bg-black/[0.02] transition-colors ${selectedIds.includes(prod.id) ? 'bg-blue-50/30' : ''}`}>
                <td>
                  <button onClick={() => toggleSelect(prod.id)} className="p-1 hover:bg-black/5 rounded transition-colors">
                    {selectedIds.includes(prod.id) ? <CheckSquare size={16} className="text-blue-500" /> : <Square size={16} className="text-black/20" />}
                  </button>
                </td>
                <td className="font-mono text-xs">
                  <Link to={`/production/${prod.id}`} className="text-blue-500 hover:underline">
                    {prod.id}
                  </Link>
                </td>
                <td className="font-medium">
                  <Link to={`/orders/${prod.orderId}`} className="hover:underline">
                    #{prod.orderId}
                  </Link>
                </td>
                <td>
                  <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${statusColors[prod.status]}`}>
                    {prod.status}
                  </span>
                </td>
                <td className="text-sm">{worker?.name || '—'}</td>
                <td className="text-sm max-w-[200px] truncate">
                  {product?.name || prod.productId}
                  {prod.variationId && <span className="text-[10px] text-black/40 block">Var: {prod.variationId}</span>}
                </td>
                <td className="text-sm font-medium">{prod.qty} шт.</td>
                <td className="text-xs text-black/40">
                  {new Date(prod.createdAt).toLocaleDateString('uk-UA')}
                </td>
              </tr>
            );
          })}
          {filteredOrders.length === 0 && (
            <tr>
              <td colSpan={8} className="text-center py-8 text-black/40">
                Виробничих замовлень не знайдено
              </td>
            </tr>
          )}
        </DataTableShell>
      </AppleCard>

      {/* Materials Modal */}
      {showMaterialsModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <AppleCard className="w-full max-w-lg p-6 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Package size={20} className="text-indigo-500" />
                <h2 className="text-xl font-bold">Необхідні матеріали</h2>
              </div>
              <button onClick={() => setShowMaterialsModal(false)} className="p-2 hover:bg-black/5 rounded-full transition-colors">
                ✕
              </button>
            </div>

            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
              {aggregatedMaterials.length > 0 ? (
                <div className="divide-y divide-black/5">
                  {aggregatedMaterials.map(m => (
                    <div key={m.materialId} className="py-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm">{m.materialId}</p>
                        <p className="text-xs text-black/40">ID: {m.materialId}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-lg">{m.qty}</p>
                        <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Кількість</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center text-black/20">
                  <AlertCircle size={32} className="mx-auto mb-2" />
                  <p>Специфікації не знайдено для вибраних замовлень</p>
                </div>
              )}
            </div>

            <div className="mt-8 flex gap-3">
              <AppleButton variant="secondary" onClick={() => setShowMaterialsModal(false)} className="flex-1">
                Закрити
              </AppleButton>
              <AppleButton onClick={() => window.print()} className="flex-1 flex items-center justify-center gap-2">
                <Printer size={16} />
                <span>Друк</span>
              </AppleButton>
            </div>
          </AppleCard>
        </div>
      )}
    </div>
  );
}
