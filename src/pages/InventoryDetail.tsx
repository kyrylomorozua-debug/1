import { useState, useEffect, useRef, FormEvent } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import { ChevronLeft, Barcode, Search, RefreshCw, CheckCircle2, AlertCircle, Package } from 'lucide-react';
import { appStore } from '../store/appStore';
import { InventoryDoc, InventoryLine } from '../domain/types';

export default function InventoryDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<InventoryDoc | null>(null);
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    refresh();
  }, [id]);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const refresh = () => {
    if (id) {
      const d = appStore.getInventoryDocById(id);
      if (d) {
        setDoc({ ...d });
      }
    }
  };

  const handleScan = (e: FormEvent) => {
    e.preventDefault();
    const barcode = barcodeInput.trim();
    if (!id || !barcode) return;

    const result = appStore.scanBarcode(id, barcode);
    setBarcodeInput('');
    if (result.success) {
      setToast({ message: `OK: ${result.name} +1`, type: 'success' });
      refresh();
    } else {
      setToast({ message: result.message || 'Помилка', type: 'error' });
    }
    scanInputRef.current?.focus();
  };

  const handleManualQtyChange = (productId: string, qty: number) => {
    if (!id) return;
    appStore.updateInventoryLineQty(id, productId, qty);
    refresh();
  };

  const handleFillDefaults = () => {
    if (!id) return;
    appStore.fillInventoryDefaults(id);
    refresh();
    setToast({ message: 'Дані оновлено', type: 'success' });
  };

  const handlePost = async () => {
    if (!id) return;
    if (window.confirm('Ви впевнені, що хочете провести інвентаризацію? Це оновить залишки на складі.')) {
      const result = await appStore.postInventoryDoc(id);
      if (result.success) {
        refresh();
        setToast({ message: 'Інвентаризацію проведено успішно', type: 'success' });
      } else {
        alert(result.message);
      }
    }
  };

  if (!doc) return <div className="p-10 text-center">Завантаження...</div>;

  const filteredLines = doc.lines.filter(l => 
    l.name.toLowerCase().includes(search.toLowerCase()) || 
    l.sku.toLowerCase().includes(search.toLowerCase()) || 
    l.barcode.includes(search)
  );

  const totals = {
    total: doc.lines.length,
    withDiff: doc.lines.filter(l => l.qtyScanned - l.qtyBook !== 0).length,
    plus: doc.lines.filter(l => l.qtyScanned - l.qtyBook > 0).length,
    minus: doc.lines.filter(l => l.qtyScanned - l.qtyBook < 0).length,
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/inventory" className="p-2 rounded-full hover:bg-black/5 transition-colors">
            <ChevronLeft size={24} />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight">Інвентаризація #{doc.id}</h1>
              <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                doc.status === 'draft' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'
              }`}>
                {doc.status === 'draft' ? 'Чернетка' : 'Проведено'}
              </span>
            </div>
            <p className="text-sm text-black/40 mt-1">
              Створено: {new Date(doc.createdAt).toLocaleString('uk-UA')}
            </p>
          </div>
        </div>
        
        {doc.status === 'draft' && (
          <div className="flex flex-col items-end gap-2">
            <div className="flex gap-3">
              <AppleButton variant="secondary" onClick={handleFillDefaults} className="flex items-center gap-2">
                <RefreshCw size={16} />
                <span>Заповнити за замовчуванням</span>
              </AppleButton>
              <AppleButton onClick={handlePost} className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 size={16} />
                <span>Провести</span>
              </AppleButton>
            </div>
            <p className="text-[10px] text-black/40 text-right max-w-[300px]">
              Оновлює список товарів у документі: додає нові позиції, не змінює вже зафіксований ‘К-сть обліку’, та зберігає ‘К-сть скан’.
            </p>
          </div>
        )}
      </div>

      {toast && (
        <div className={`fixed top-8 right-8 z-50 px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 ${
          toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
          <span className="font-medium">{toast.message}</span>
        </div>
      )}

      {doc.status === 'draft' && (
        <AppleCard className="p-6 bg-black text-white">
          <form onSubmit={handleScan} className="relative">
            <Barcode className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20" size={24} />
            <input 
              ref={scanInputRef}
              autoFocus
              type="text" 
              placeholder="Скануйте штрихкод..." 
              className="w-full bg-white/10 border-none rounded-2xl py-4 pl-14 pr-4 text-xl outline-none focus:bg-white/20 transition-all placeholder:text-white/20"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
            />
          </form>
        </AppleCard>
      )}

      <AppleCard className="p-4">
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="Пошук за назвою, SKU або штрихкодом..." 
              className="w-full bg-black/5 border-none rounded-xl py-2 pl-10 pr-4 text-sm outline-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <DataTableShell headers={['Фото', 'Назва', 'SKU', 'Штрихкод', 'К-сть обліку', 'К-сть скан', 'Різниця']}>
          {filteredLines.map((line) => {
            const diff = line.qtyScanned - line.qtyBook;
            const rowClass = diff > 0 ? 'bg-emerald-50/50' : diff < 0 ? 'bg-red-50/50' : '';
            
            return (
              <tr key={line.productId} className={rowClass}>
                <td>
                  <div className="w-10 h-10 rounded-lg bg-black/5 flex items-center justify-center">
                    <Package size={16} className="text-black/20" />
                  </div>
                </td>
                <td>
                  <span className="font-medium text-sm">{line.name}</span>
                </td>
                <td className="text-xs text-black/40">{line.sku}</td>
                <td className="text-xs font-mono">{line.barcode}</td>
                <td className="font-medium text-center">{line.qtyBook}</td>
                <td className="text-center">
                  {doc.status === 'draft' ? (
                    <input 
                      type="number" 
                      className="w-20 bg-black/5 border-none rounded-lg px-2 py-1 text-center font-bold outline-none focus:ring-2 focus:ring-black/5"
                      value={line.qtyScanned}
                      onChange={(e) => handleManualQtyChange(line.productId, parseInt(e.target.value) || 0)}
                    />
                  ) : (
                    <span className="font-bold">{line.qtyScanned}</span>
                  )}
                </td>
                <td className={`text-center font-bold ${diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : 'text-black/20'}`}>
                  {diff > 0 ? `+${diff}` : diff}
                </td>
              </tr>
            );
          })}
        </DataTableShell>
      </AppleCard>

      <div className="fixed bottom-0 left-64 right-0 bg-white/80 backdrop-blur-md border-t border-black/5 p-4 z-40">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex gap-8">
            <div className="flex flex-col">
              <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Всього позицій</span>
              <span className="text-lg font-bold">{totals.total}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider">З різницею</span>
              <span className="text-lg font-bold text-amber-600">{totals.withDiff}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Плюс</span>
              <span className="text-lg font-bold text-emerald-600">{totals.plus}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Мінус</span>
              <span className="text-lg font-bold text-red-600">{totals.minus}</span>
            </div>
          </div>
          
          {doc.status === 'draft' && (
            <AppleButton onClick={handlePost} className="bg-emerald-600 hover:bg-emerald-700">
              Провести інвентаризацію
            </AppleButton>
          )}
        </div>
      </div>
    </div>
  );
}
