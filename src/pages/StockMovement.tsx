import { useState, useEffect, useMemo } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import { Search, Filter, ArrowRight, Package, X, ExternalLink } from 'lucide-react';
import { appStore } from '../store/appStore';
import { StockMovement, Product } from '../domain/types';
import { Link } from 'react-router-dom';

export default function StockMovementList() {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [searchProduct, setSearchProduct] = useState('');
  const [searchSourceId, setSearchSourceId] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [selectedGroup, setSelectedGroup] = useState<{ type: string; id: string } | null>(null);

  useEffect(() => {
    setMovements(appStore.getStockMovements());
    setProducts(appStore.getProducts());
  }, []);

  const filteredMovements = useMemo(() => {
    return movements.filter(m => {
      const product = products.find(p => p.id === m.productId);
      const productName = product?.name.toLowerCase() || '';
      const productSku = m.sku.toLowerCase();
      
      const matchesProduct = productName.includes(searchProduct.toLowerCase()) || productSku.includes(searchProduct.toLowerCase());
      const matchesSourceId = m.sourceId.toLowerCase().includes(searchSourceId.toLowerCase());
      const matchesType = filterType === 'all' || m.sourceType === filterType;

      return matchesProduct && matchesSourceId && matchesType;
    });
  }, [movements, products, searchProduct, searchSourceId, filterType]);

  const groupMovements = useMemo(() => {
    if (!selectedGroup) return [];
    return movements.filter(m => m.sourceType === selectedGroup.type && m.sourceId === selectedGroup.id);
  }, [movements, selectedGroup]);

  const getSourceLabel = (type: string) => {
    switch (type) {
      case 'inventory': return 'Інвентаризація';
      case 'shipment': return 'Відвантаження';
      case 'manual': return 'Ручне';
      default: return 'Інше';
    }
  };

  const getSourceColor = (type: string) => {
    switch (type) {
      case 'inventory': return 'bg-blue-100 text-blue-600';
      case 'shipment': return 'bg-purple-100 text-purple-600';
      case 'manual': return 'bg-amber-100 text-amber-600';
      default: return 'bg-black/5 text-black/40';
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20">
      <h1 className="text-3xl font-bold tracking-tight">Рух товару</h1>

      <AppleCard className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="Товар або SKU..." 
              className="w-full bg-black/5 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
              value={searchProduct}
              onChange={(e) => setSearchProduct(e.target.value)}
            />
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="ID документа..." 
              className="w-full bg-black/5 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
              value={searchSourceId}
              onChange={(e) => setSearchSourceId(e.target.value)}
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <select 
              className="w-full bg-black/5 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none appearance-none"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="all">Всі типи</option>
              <option value="inventory">Інвентаризація</option>
              <option value="shipment">Відвантаження</option>
              <option value="manual">Ручне</option>
              <option value="other">Інше</option>
            </select>
          </div>
        </div>

        <DataTableShell headers={['Час', 'Товар', 'Штрихкод', 'Дельта', 'До/Після', 'Джерело', 'ID']}>
          {filteredMovements.map((m) => {
            const product = products.find(p => p.id === m.productId);
            return (
              <tr 
                key={m.id} 
                className="cursor-pointer hover:bg-black/[0.02] transition-colors"
                onClick={() => setSelectedGroup({ type: m.sourceType, id: m.sourceId })}
              >
                <td className="text-[10px] text-black/40 font-mono">
                  {new Date(m.createdAt).toLocaleString('uk-UA')}
                </td>
                <td>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{product?.name || 'Невідомий товар'}</span>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider">{m.sku}</span>
                  </div>
                </td>
                <td className="text-xs font-mono text-black/40">{m.barcode}</td>
                <td>
                  <span className={`font-bold ${m.qtyDelta > 0 ? 'text-emerald-600' : m.qtyDelta < 0 ? 'text-red-600' : 'text-black/20'}`}>
                    {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                  </span>
                </td>
                <td className="text-xs text-black/60">
                  <div className="flex items-center gap-1">
                    <span>{m.qtyBefore}</span>
                    <ArrowRight size={10} className="text-black/20" />
                    <span className="font-bold text-black">{m.qtyAfter}</span>
                  </div>
                </td>
                <td>
                  <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider ${getSourceColor(m.sourceType)}`}>
                    {getSourceLabel(m.sourceType)}
                  </span>
                </td>
                <td className="text-xs font-bold">#{m.sourceId}</td>
              </tr>
            );
          })}
          {filteredMovements.length === 0 && (
            <tr>
              <td colSpan={7} className="text-center py-10 text-black/20">Рухів не знайдено</td>
            </tr>
          )}
        </DataTableShell>
      </AppleCard>

      {/* Group View Modal */}
      {selectedGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in">
          <AppleCard className="w-full max-w-4xl max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-bottom border-black/5 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-xl ${getSourceColor(selectedGroup.type)}`}>
                  <Package size={20} />
                </div>
                <div>
                  <h2 className="text-xl font-bold">Документ: {getSourceLabel(selectedGroup.type)} #{selectedGroup.id}</h2>
                  <p className="text-xs text-black/40">Всі рухи товару за цим документом</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {selectedGroup.type === 'inventory' && (
                  <Link 
                    to={`/inventory/${selectedGroup.id}`}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-black/5 text-black hover:bg-black/10 transition-all text-sm font-medium"
                  >
                    <ExternalLink size={16} />
                    <span>Перейти до документа</span>
                  </Link>
                )}
                <button 
                  onClick={() => setSelectedGroup(null)}
                  className="p-2 rounded-full hover:bg-black/5 transition-colors"
                >
                  <X size={24} />
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              <DataTableShell headers={['Товар', 'SKU', 'Дельта', 'До', 'Після']}>
                {groupMovements.map(m => {
                  const product = products.find(p => p.id === m.productId);
                  return (
                    <tr key={m.id}>
                      <td className="text-sm font-medium">{product?.name}</td>
                      <td className="text-xs text-black/40">{m.sku}</td>
                      <td>
                        <span className={`font-bold ${m.qtyDelta > 0 ? 'text-emerald-600' : m.qtyDelta < 0 ? 'text-red-600' : 'text-black/20'}`}>
                          {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                        </span>
                      </td>
                      <td className="text-sm">{m.qtyBefore}</td>
                      <td className="text-sm font-bold">{m.qtyAfter}</td>
                    </tr>
                  );
                })}
              </DataTableShell>
            </div>
          </AppleCard>
        </div>
      )}
    </div>
  );
}
