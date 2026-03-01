import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import ClickableRow from '../components/ui/ClickableRow';
import { ClipboardList, Plus, Search, Filter } from 'lucide-react';
import { appStore } from '../store/appStore';
import { InventoryDoc } from '../domain/types';

export default function InventoryList() {
  const [docs, setDocs] = useState<InventoryDoc[]>([]);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    setDocs(appStore.getInventoryDocs());
  }, []);

  const handleCreate = () => {
    const id = appStore.createInventoryDoc();
    navigate(`/inventory/${id}`);
  };

  const filteredDocs = docs.filter(d => 
    d.id.toLowerCase().includes(search.toLowerCase()) || 
    d.note?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Інвентаризація</h1>
        <AppleButton onClick={handleCreate} className="flex items-center gap-2">
          <Plus size={18} />
          <span>Нова інвентаризація</span>
        </AppleButton>
      </div>

      <AppleCard className="p-4">
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="Пошук за ID або коментарем..." 
              className="w-full bg-black/5 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <AppleButton variant="secondary" className="flex items-center gap-2">
              <Filter size={16} />
              <span>Фільтри</span>
            </AppleButton>
          </div>
        </div>

        <DataTableShell headers={['Дата', 'ID', 'Статус', 'Коментар', 'Рядків', 'Дії']}>
          {filteredDocs.map((doc) => (
            <ClickableRow key={doc.id} href={`/inventory/${doc.id}`}>
              <td className="text-black/60 text-xs">
                {new Date(doc.createdAt).toLocaleString('uk-UA')}
              </td>
              <td className="font-bold">#{doc.id}</td>
              <td>
                <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                  doc.status === 'draft' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'
                }`}>
                  {doc.status === 'draft' ? 'Чернетка' : 'Проведено'}
                </span>
              </td>
              <td className="text-sm text-black/60 truncate max-w-[200px]">
                {doc.note || '—'}
              </td>
              <td className="font-medium">{doc.lines.length}</td>
              <td>
                <AppleButton variant="secondary" className="py-1 px-3 text-[10px]">
                  Переглянути
                </AppleButton>
              </td>
            </ClickableRow>
          ))}
          {filteredDocs.length === 0 && (
            <tr>
              <td colSpan={6} className="text-center py-10 text-black/20">Документів не знайдено</td>
            </tr>
          )}
        </DataTableShell>
      </AppleCard>
    </div>
  );
}
