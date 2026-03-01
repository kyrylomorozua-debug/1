import { useState, useEffect } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import { ClipboardList, Search, Plus, AlertCircle, CheckCircle2 } from 'lucide-react';
import { appStore } from '../store/appStore';
import { MaterialReceipt, Material } from '../domain/types';

export default function MaterialReceipts() {
  const [receipts, setReceipts] = useState<MaterialReceipt[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newReceipt, setNewReceipt] = useState({ 
    supplier: '', 
    items: [{ materialId: '', qty: 0, cost: 0 }] 
  });

  useEffect(() => {
    refresh();
  }, []);

  const refresh = async () => {
    const data = await appStore.getMaterialReceipts();
    setReceipts(data);
    const mats = await appStore.getMaterials();
    setMaterials(mats);
  };

  const handleAddReceipt = async () => {
    if (!newReceipt.supplier || newReceipt.items.some(i => !i.materialId || i.qty <= 0)) return;
    const result = await appStore.createMaterialReceipt(newReceipt);
    if (result.success) {
      setShowAddModal(false);
      setNewReceipt({ supplier: '', items: [{ materialId: '', qty: 0, cost: 0 }] });
      refresh();
    } else {
      alert(result.message);
    }
  };

  const handlePostReceipt = async (id: string) => {
    if (window.confirm('Ви впевнені, що хочете провести це надходження? Це оновить залишки матеріалів.')) {
      const result = await appStore.postMaterialReceipt(id);
      if (result.success) {
        refresh();
      } else {
        alert(result.message);
      }
    }
  };

  const filteredReceipts = receipts.filter(r => 
    r.supplier.toLowerCase().includes(search.toLowerCase()) || 
    r.id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 flex items-center justify-center">
            <ClipboardList size={20} className="text-amber-500" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Надходження матеріалів</h1>
        </div>
        <AppleButton onClick={() => setShowAddModal(true)} className="flex items-center gap-2">
          <Plus size={20} />
          <span>Нове надходження</span>
        </AppleButton>
      </div>

      <AppleCard className="p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/40" />
          <input 
            type="text" 
            placeholder="Пошук за постачальником або ID..." 
            className="w-full pl-9 pr-4 py-2 bg-black/5 border-none rounded-xl text-sm outline-none focus:ring-2 focus:ring-black/5 transition-all"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </AppleCard>

      <AppleCard className="overflow-hidden">
        <DataTableShell headers={['ID', 'Постачальник', 'Статус', 'Дата', 'Сума', 'Дії']}>
          {filteredReceipts.map(r => {
            const total = r.items.reduce((sum, i) => sum + (i.qty * i.cost), 0);
            return (
              <tr key={r.id} className="hover:bg-black/[0.02] transition-colors">
                <td className="font-mono text-xs">{r.id}</td>
                <td className="font-medium">{r.supplier}</td>
                <td>
                  <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    r.status === 'posted' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'
                  }`}>
                    {r.status === 'posted' ? 'Проведено' : 'Чернетка'}
                  </span>
                </td>
                <td className="text-xs text-black/40">
                  {new Date(r.createdAt).toLocaleDateString('uk-UA')}
                </td>
                <td className="font-bold">{total} грн</td>
                <td>
                  {r.status === 'draft' && (
                    <button 
                      onClick={() => handlePostReceipt(r.id)}
                      className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-500 transition-colors"
                      title="Провести"
                    >
                      <CheckCircle2 size={16} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
          {filteredReceipts.length === 0 && (
            <tr>
              <td colSpan={6} className="text-center py-8 text-black/40">
                Надходжень не знайдено
              </td>
            </tr>
          )}
        </DataTableShell>
      </AppleCard>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <AppleCard className="w-full max-w-2xl p-6 animate-in zoom-in-95 duration-200">
            <h2 className="text-xl font-bold mb-6">Нове надходження</h2>
            <div className="space-y-6">
              <div>
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Постачальник</label>
                <input 
                  type="text" 
                  className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none"
                  value={newReceipt.supplier}
                  onChange={(e) => setNewReceipt({ ...newReceipt, supplier: e.target.value })}
                />
              </div>
              
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Позиції</label>
                  <button 
                    onClick={() => setNewReceipt({ ...newReceipt, items: [...newReceipt.items, { materialId: '', qty: 0, cost: 0 }] })}
                    className="text-xs font-bold text-blue-500 hover:underline"
                  >
                    + Додати позицію
                  </button>
                </div>
                {newReceipt.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-4 gap-3">
                    <div className="col-span-2">
                      <select 
                        className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none"
                        value={item.materialId}
                        onChange={(e) => {
                          const items = [...newReceipt.items];
                          items[idx].materialId = e.target.value;
                          setNewReceipt({ ...newReceipt, items });
                        }}
                      >
                        <option value="">Виберіть матеріал</option>
                        {materials.map(m => (
                          <option key={m.id} value={m.id}>{m.name} ({m.sku})</option>
                        ))}
                      </select>
                    </div>
                    <input 
                      type="number" 
                      placeholder="К-сть"
                      className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none"
                      value={item.qty || ''}
                      onChange={(e) => {
                        const items = [...newReceipt.items];
                        items[idx].qty = parseFloat(e.target.value) || 0;
                        setNewReceipt({ ...newReceipt, items });
                      }}
                    />
                    <input 
                      type="number" 
                      placeholder="Ціна"
                      className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none"
                      value={item.cost || ''}
                      onChange={(e) => {
                        const items = [...newReceipt.items];
                        items[idx].cost = parseFloat(e.target.value) || 0;
                        setNewReceipt({ ...newReceipt, items });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-8 flex gap-3">
              <AppleButton variant="secondary" onClick={() => setShowAddModal(false)} className="flex-1">
                Скасувати
              </AppleButton>
              <AppleButton onClick={handleAddReceipt} className="flex-1">
                Створити чернетку
              </AppleButton>
            </div>
          </AppleCard>
        </div>
      )}
    </div>
  );
}
