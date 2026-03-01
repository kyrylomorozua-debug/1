import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import AppleCard from '../components/ui/AppleCard';
import DataTableShell from '../components/ui/DataTableShell';
import AmountDisplay from '../components/ui/AmountDisplay';
import { CreditCard, Eye, X } from 'lucide-react';
import { appStore } from '../store/appStore';

export default function MonoAcquiring() {
  const [payments, setPayments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPayment, setSelectedPayment] = useState<any | null>(null);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      try {
        const data = await appStore.fetchMonoAcquiringPayments();
        // Sort by date descending
        data.sort((a: any, b: any) => new Date(b.modifiedDate).getTime() - new Date(a.modifiedDate).getTime());
        setPayments(data);
      } catch (e) {
        console.error('Failed to load mono acquiring payments', e);
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Plata by Mono</h1>
      </div>

      <AppleCard className="p-0 overflow-hidden">
        <DataTableShell
          headers={['Дата', 'Інвойс', 'Референс', 'Сума', 'Статус', 'Замовлення', '']}
        >
          {isLoading ? (
            <tr>
              <td colSpan={7} className="text-center py-8 text-black/40">Завантаження...</td>
            </tr>
          ) : payments.length === 0 ? (
            <tr>
              <td colSpan={7} className="text-center py-8 text-black/40">Немає платежів</td>
            </tr>
          ) : (
            payments.map((p) => {
              const colors: Record<string, string> = {
                success: 'bg-emerald-100 text-emerald-700',
                created: 'bg-blue-100 text-blue-700',
                processing: 'bg-amber-100 text-amber-700',
                failure: 'bg-red-100 text-red-700',
                reversed: 'bg-purple-100 text-purple-700',
              };
              const color = colors[p.status] || 'bg-black/5 text-black/60';

              return (
                <tr key={p.id}>
                  <td>{new Date(p.modifiedDate).toLocaleString('uk-UA')}</td>
                  <td><span className="font-mono text-xs">{p.invoiceId}</span></td>
                  <td>{p.reference || '—'}</td>
                  <td><AmountDisplay amount={p.amount} /></td>
                  <td>
                    <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${color}`}>
                      {p.status}
                    </span>
                  </td>
                  <td>
                    {p.linkedOrderId ? (
                      <Link to={`/orders/${p.linkedOrderId}`} className="text-blue-500 hover:underline">
                        #{p.linkedOrderId}
                      </Link>
                    ) : '—'}
                  </td>
                  <td>
                    <button 
                      onClick={() => setSelectedPayment(p)}
                      className="p-2 hover:bg-black/5 rounded-xl transition-colors"
                    >
                      <Eye size={16} className="text-black/40" />
                    </button>
                  </td>
                </tr>
              );
            })
          )}
        </DataTableShell>
      </AppleCard>

      {selectedPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/20 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-black/5">
              <h3 className="font-semibold flex items-center gap-2">
                <CreditCard size={18} className="text-black/40" />
                Деталі платежу
              </h3>
              <button 
                onClick={() => setSelectedPayment(null)}
                className="p-2 hover:bg-black/5 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Invoice ID</span>
                  <span className="font-mono text-sm">{selectedPayment.invoiceId}</span>
                </div>
                <div>
                  <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Статус</span>
                  <span className="font-medium">{selectedPayment.status}</span>
                </div>
                <div>
                  <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Сума</span>
                  <span className="font-medium">{selectedPayment.amount} грн</span>
                </div>
                <div>
                  <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Референс</span>
                  <span className="font-medium">{selectedPayment.reference || '—'}</span>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block">Raw Payload</span>
                <pre className="bg-black/5 p-4 rounded-xl text-xs font-mono overflow-x-auto">
                  {JSON.stringify(selectedPayment.rawPayload, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
