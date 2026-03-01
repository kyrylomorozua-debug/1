import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import { ChevronLeft, Factory, AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';
import { appStore } from '../store/appStore';
import { ProductionOrder, ProductionStatus, Worker } from '../domain/types';

export default function ProductionDetail() {
  const { id } = useParams();
  const [productionOrder, setProductionOrder] = useState<ProductionOrder | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    refresh();
  }, [id]);

  const refresh = async () => {
    if (id) {
      const p = await appStore.getProductionOrderById(id);
      if (p) {
        setProductionOrder({...p});
        setWorkers(appStore.getWorkers());
      }
    }
  };

  if (!productionOrder) return <div className="p-10 text-center">Завантаження...</div>;

  const handleProductionStatus = async (status: ProductionStatus) => {
    setError(null);
    const result = await appStore.setProductionStatus(productionOrder.id, status);
    if (result.success) {
      refresh();
    } else {
      setError(result.message);
    }
  };

  const handleAssignWorker = (workerId: string) => {
    appStore.assignProduction(productionOrder.id, workerId || null);
    refresh();
  };

  const statusColors: Record<string, string> = {
    'Нове': 'bg-gray-100 text-gray-600',
    'В роботі': 'bg-blue-100 text-blue-600',
    'Вироблено': 'bg-emerald-100 text-emerald-600',
    'Скасовано': 'bg-red-100 text-red-600',
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 px-6 py-4 rounded-2xl flex items-center gap-3 shadow-sm animate-in fade-in slide-in-from-top-4">
          <AlertCircle size={20} />
          <p className="font-medium">{error}</p>
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-600">✕</button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/production" className="p-2 rounded-full hover:bg-black/5 transition-colors">
            <ChevronLeft size={24} />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight">Виробниче #{productionOrder.id}</h1>
              <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider w-fit ${statusColors[productionOrder.status]}`}>
                {productionOrder.status}
              </span>
            </div>
            <p className="text-sm text-black/40 mt-1">
              Створено: {new Date(productionOrder.createdAt).toLocaleString('uk-UA')}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-black/40 uppercase font-bold tracking-wider">Замовлення</p>
          <Link to={`/orders/${productionOrder.orderId}`} className="text-xl font-bold text-blue-500 hover:underline">
            #{productionOrder.orderId}
          </Link>
        </div>
      </div>

      <AppleCard className="p-6">
        <div className="flex items-center gap-2 mb-6">
          <Factory size={20} className="text-black/40" />
          <h2 className="text-lg font-semibold">Деталі виробництва</h2>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Оновлено</p>
              <p className="text-sm font-medium">{new Date(productionOrder.updatedAt).toLocaleString('uk-UA')}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Майстер</p>
              <select 
                className="bg-black/5 border-none rounded-lg px-3 py-2 text-sm outline-none font-medium"
                value={productionOrder.assigneeId || ''}
                onChange={(e) => handleAssignWorker(e.target.value)}
                disabled={productionOrder.status === 'Видано на склад' || productionOrder.status === 'Скасовано'}
              >
                <option value="">Не призначено</option>
                {workers.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Товар</p>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-black/5 gap-4">
              <div>
                <p className="text-base font-medium">ID Товару: {productionOrder.productId}</p>
                <p className="text-sm text-black/40 font-mono mt-1">
                  Variation: {productionOrder.variationId || 'N/A'} | К-сть: {productionOrder.qty}
                </p>
              </div>
            </div>
          </div>

          {productionOrder.status !== 'Вироблено' && productionOrder.status !== 'Скасовано' && (
            <div className="pt-6 border-t border-black/5 flex flex-wrap gap-3">
              {productionOrder.status === 'Нове' && (
                <AppleButton onClick={() => handleProductionStatus('В роботі')} className="flex-1 py-3">
                  В роботу
                </AppleButton>
              )}
              {productionOrder.status === 'В роботі' && (
                <AppleButton onClick={() => handleProductionStatus('Вироблено')} className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white">
                  Вироблено
                </AppleButton>
              )}
              <AppleButton variant="secondary" onClick={() => handleProductionStatus('Скасовано')} className="py-3 text-red-500 px-6">
                Скасувати
              </AppleButton>
            </div>
          )}
        </div>
      </AppleCard>
    </div>
  );
}
