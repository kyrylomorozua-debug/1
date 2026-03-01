import { useState, useEffect } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import { Package, Search, Plus, AlertCircle } from 'lucide-react';
import { appStore } from '../store/appStore';
import { Material } from '../domain/types';

export default function Materials() {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newMaterial, setNewMaterial] = useState({ name: '', sku: '', supplier: '' });

  useEffect(() => {
    refresh();
  }, []);

  const refresh = async () => {
    const data = await appStore.getMaterials();
    setMaterials(data);
  };

  const handleAddMaterial = async () => {
    if (!newMaterial.name || !newMaterial.sku) return;
    const result = await appStore.createMaterial(newMaterial);
    if (result.success) {
      setShowAddModal(false);
      setNewMaterial({ name: '', sku: '', supplier: '' });
      refresh();
    } else {
      alert(result.message);
    }
  };

  const filteredMaterials = materials.filter(m => 
    m.name.toLowerCase().includes(search.toLowerCase()) || 
    m.sku.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center">
            <Package size={20} className="text-emerald-500" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Матеріали</h1>
        </div>
        <AppleButton onClick={() => setShowAddModal(true)} className="flex items-center gap-2">
          <Plus size={20} />
          <span>Додати матеріал</span>
        </AppleButton>
      </div>

      <AppleCard className="p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/40" />
          <input 
            type="text" 
            placeholder="Пошук за назвою або SKU..." 
            className="w-full pl-9 pr-4 py-2 bg-black/5 border-none rounded-xl text-sm outline-none focus:ring-2 focus:ring-black/5 transition-all"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </AppleCard>

      <AppleCard className="overflow-hidden">
        <DataTableShell headers={['SKU', 'Назва', 'Залишок', 'Постачальник']}>
          {filteredMaterials.map(m => (
            <tr key={m.id} className="hover:bg-black/[0.02] transition-colors">
              <td className="font-mono text-xs">{m.sku}</td>
              <td className="font-medium">{m.name}</td>
              <td className={`font-bold ${m.stock < 0 ? 'text-red-500' : 'text-emerald-600'}`}>
                {m.stock}
              </td>
              <td className="text-sm text-black/40">{m.supplier || '—'}</td>
            </tr>
          ))}
          {filteredMaterials.length === 0 && (
            <tr>
              <td colSpan={4} className="text-center py-8 text-black/40">
                Матеріалів не знайдено
              </td>
            </tr>
          )}
        </DataTableShell>
      </AppleCard>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <AppleCard className="w-full max-w-md p-6 animate-in zoom-in-95 duration-200">
            <h2 className="text-xl font-bold mb-6">Новий матеріал</h2>
            <div className="space-y-4">
              <div>
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Назва</label>
                <input 
                  type="text" 
                  className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none"
                  value={newMaterial.name}
                  onChange={(e) => setNewMaterial({ ...newMaterial, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">SKU</label>
                <input 
                  type="text" 
                  className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none"
                  value={newMaterial.sku}
                  onChange={(e) => setNewMaterial({ ...newMaterial, sku: e.target.value })}
                />
              </div>
              <div>
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Постачальник</label>
                <input 
                  type="text" 
                  className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none"
                  value={newMaterial.supplier}
                  onChange={(e) => setNewMaterial({ ...newMaterial, supplier: e.target.value })}
                />
              </div>
            </div>
            <div className="mt-8 flex gap-3">
              <AppleButton variant="secondary" onClick={() => setShowAddModal(false)} className="flex-1">
                Скасувати
              </AppleButton>
              <AppleButton onClick={handleAddMaterial} className="flex-1">
                Створити
              </AppleButton>
            </div>
          </AppleCard>
        </div>
      )}
    </div>
  );
}
