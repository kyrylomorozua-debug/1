import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import AmountDisplay from '../components/ui/AmountDisplay';
import { CreditCard, Search, Filter, Link as LinkIcon, ExternalLink, Box, RefreshCw, Trash2, Calendar, User, Info, Database, X } from 'lucide-react';
import { appStore } from '../store/appStore';
import { BankTransaction, Order } from '../domain/types';

export default function Payments() {
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [showLinkModal, setShowLinkModal] = useState<BankTransaction | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState<BankTransaction | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [txRes, ordersRes] = await Promise.all([
          fetch('/api/bank-transactions'),
          fetch('/api/orders')
        ]);
        
        if (txRes.ok) {
          const data = await txRes.json();
          if (data.success) setTransactions(data.transactions);
        }
        
        if (ordersRes.ok) {
          const data = await ordersRes.json();
          if (data.success) setOrders(data.orders);
        }
      } catch (error) {
        console.error('Failed to fetch payments data', error);
      }
    };
    fetchData();
    const unsubscribe = appStore.subscribe(fetchData);
    return () => unsubscribe();
  }, []);

  const filteredTransactions = transactions.filter(t => 
    (t.payerName?.toLowerCase().includes(search.toLowerCase()) || 
     t.description?.toLowerCase().includes(search.toLowerCase()) ||
     t.amount.toString().includes(search))
  );

  const handleLink = async () => {
    const tx = showLinkModal || showDetailsModal;
    if (tx && selectedOrderId) {
      const result = await appStore.linkTransactionToOrder(tx.id, selectedOrderId);
      if (result.success) {
        setShowLinkModal(null);
        setShowDetailsModal(null);
        setSelectedOrderId(null);
      } else {
        alert(result.message);
      }
    }
  };

  const handleUnlink = async (e: React.MouseEvent | null, transactionId: string) => {
    if (e) e.stopPropagation();
    if (window.confirm('Ви впевнені, що хочете відв’язати цей платіж?')) {
      const result = await appStore.unlinkTransactionFromOrder(transactionId);
      if (!result.success) {
        alert(result.message);
      } else if (showDetailsModal) {
        setShowDetailsModal(null);
      }
    }
  };

  const handleRowClick = (t: BankTransaction) => {
    setShowDetailsModal(t);
  };

  const handleSyncMono = async () => {
    setIsSyncing(true);
    try {
      const data = await appStore.syncMonobank();
      if (data.success) {
        alert('Синхронізація Monobank завершена');
      } else {
        alert('Помилка: ' + (data.errors?.[0] || 'Невідома помилка'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Платежі (FOP)</h1>
        <div className="flex gap-2">
          <AppleButton 
            variant="secondary" 
            className="flex items-center gap-2"
            onClick={handleSyncMono}
            disabled={isSyncing}
          >
            <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
            <span>Імпорт Monobank</span>
          </AppleButton>
        </div>
      </div>

      <AppleCard className="p-4">
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="Пошук за платником, описом або сумою…" 
              className="w-full bg-black/5 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <AppleButton variant="secondary" className="flex items-center gap-2">
            <Filter size={16} />
            <span>Фільтри</span>
          </AppleButton>
        </div>

        <DataTableShell headers={['Дата', 'Платник', 'Опис', 'Сума', 'Статус', 'Дії']}>
          {filteredTransactions.map((t) => (
            <tr 
              key={t.id} 
              className="cursor-pointer hover:bg-black/[0.02] transition-colors"
              onClick={() => handleRowClick(t)}
            >
              <td className="text-xs text-black/40">
                {new Date(t.occurredAt).toLocaleString('uk-UA')}
              </td>
              <td className="font-medium">{t.payerName || 'Невідомо'}</td>
              <td className="text-xs text-black/60 max-w-[250px] truncate">{t.description}</td>
              <td>
                <AmountDisplay amount={t.amount} className="text-sm" />
              </td>
              <td>
                {t.linkedOrderId ? (
                  <span className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-blue-50 text-blue-600 text-[10px] font-bold uppercase tracking-wider w-fit">
                    <Box size={12} />
                    Замовлення #{t.linkedOrderId}
                  </span>
                ) : (
                  <span className="px-2 py-1 rounded-md bg-red-50 text-red-400 text-[10px] font-bold uppercase tracking-wider">
                    Не прив’язано
                  </span>
                )}
              </td>
              <td>
                <div className="flex gap-2">
                  {!t.linkedOrderId ? (
                    <AppleButton 
                      variant="secondary"
                      className="py-1 px-3 text-[10px]"
                      onClick={(e) => { e.stopPropagation(); setShowLinkModal(t); }}
                    >
                      Прив’язати
                    </AppleButton>
                  ) : (
                    <AppleButton 
                      variant="secondary"
                      className="py-1 px-3 text-[10px] text-red-500 hover:bg-red-50"
                      onClick={(e) => handleUnlink(e, t.id)}
                    >
                      Відв’язати
                    </AppleButton>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {filteredTransactions.length === 0 && (
            <tr>
              <td colSpan={6} className="text-center py-20 text-black/20">Транзакцій не знайдено</td>
            </tr>
          )}
        </DataTableShell>
      </AppleCard>

      {/* Details Modal */}
      {showDetailsModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <AppleCard className="max-w-2xl w-full p-0 shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-black/5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h3 className="text-xl font-bold">Деталі платежу</h3>
                  <p className="text-xs text-black/40">ID: {showDetailsModal.id}</p>
                </div>
              </div>
              <button onClick={() => setShowDetailsModal(null)} className="text-black/40 hover:text-black">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-6">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 flex items-center gap-1.5">
                      <Calendar size={12} /> Дата та час
                    </label>
                    <p className="text-sm font-medium">{new Date(showDetailsModal.occurredAt).toLocaleString('uk-UA')}</p>
                  </div>
                  
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 flex items-center gap-1.5">
                      <CreditCard size={12} /> Сума
                    </label>
                    <AmountDisplay amount={showDetailsModal.amount} className="text-lg" />
                  </div>

                  {showDetailsModal.payerName && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 flex items-center gap-1.5">
                        <User size={12} /> Платник
                      </label>
                      <p className="text-sm font-medium">{showDetailsModal.payerName}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-6">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 flex items-center gap-1.5">
                      <Info size={12} /> Опис
                    </label>
                    <p className="text-sm text-black/70 leading-relaxed">{showDetailsModal.description || '—'}</p>
                  </div>

                  {showDetailsModal.counterpartyName && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 flex items-center gap-1.5">
                        <User size={12} /> Контрагент
                      </label>
                      <p className="text-sm font-medium">{showDetailsModal.counterpartyName}</p>
                      {showDetailsModal.counterpartyIban && (
                        <p className="text-[10px] text-black/40 font-mono">{showDetailsModal.counterpartyIban}</p>
                      )}
                    </div>
                  )}

                  {showDetailsModal.account && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 flex items-center gap-1.5">
                        <Database size={12} /> Рахунок
                      </label>
                      <p className="text-sm font-medium">{showDetailsModal.account}</p>
                    </div>
                  )}
                </div>
              </div>

              {showDetailsModal.linkedOrderId && (
                <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Box className="text-blue-500" size={20} />
                    <div>
                      <p className="text-xs font-bold text-blue-700 uppercase tracking-wider">Прив’язано до замовлення</p>
                      <p className="text-sm font-medium">Замовлення #{showDetailsModal.linkedOrderId}</p>
                    </div>
                  </div>
                  <AppleButton 
                    variant="secondary" 
                    className="py-1.5 px-4 text-xs"
                    onClick={() => navigate(`/orders/${showDetailsModal.linkedOrderId}`)}
                  >
                    Переглянути
                  </AppleButton>
                </div>
              )}

              <div className="space-y-4">
                <h4 className="text-sm font-bold border-b border-black/5 pb-2">Деталі транзакції</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Transaction ID</span>
                    <span className="font-mono text-xs">{showDetailsModal.raw?.id || showDetailsModal.id}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Дата транзакції</span>
                    <span className="text-sm">{showDetailsModal.raw?.time ? new Date(showDetailsModal.raw.time * 1000).toLocaleString('uk-UA') : new Date(showDetailsModal.occurredAt).toLocaleString('uk-UA')}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Сума</span>
                    <span className="text-sm font-medium">{(showDetailsModal.raw?.amount || 0) / 100} UAH</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Валюта</span>
                    <span className="text-sm">{showDetailsModal.raw?.currencyCode === 980 ? 'UAH' : showDetailsModal.raw?.currencyCode || showDetailsModal.currency}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Контрагент</span>
                    <span className="text-sm">{showDetailsModal.raw?.counterEdrpou || showDetailsModal.raw?.counterIban || showDetailsModal.payerName || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Опис</span>
                    <span className="text-sm">{showDetailsModal.raw?.description || showDetailsModal.description || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">MCC</span>
                    <span className="text-sm">{showDetailsModal.raw?.mcc || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Баланс після</span>
                    <span className="text-sm">{(showDetailsModal.raw?.balance || 0) / 100} UAH</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-black/40 uppercase font-bold tracking-wider block mb-1">Статус Hold</span>
                    <span className="text-sm">{showDetailsModal.raw?.hold ? 'Так' : 'Ні'}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 bg-black/5 border-t border-black/5 flex justify-between gap-4">
              <AppleButton variant="secondary" onClick={() => setShowDetailsModal(null)}>Закрити</AppleButton>
              <div className="flex gap-3">
                {showDetailsModal.linkedOrderId ? (
                  <AppleButton 
                    variant="secondary" 
                    className="text-red-500 hover:bg-red-50"
                    onClick={() => handleUnlink(null, showDetailsModal.id)}
                  >
                    Відв’язати
                  </AppleButton>
                ) : (
                  <AppleButton onClick={() => setShowLinkModal(showDetailsModal)}>Прив’язати до замовлення</AppleButton>
                )}
              </div>
            </div>
          </AppleCard>
        </div>
      )}

      {/* Linking Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <AppleCard className="max-w-md w-full p-8 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                  <LinkIcon size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-bold">Прив’язати до замовлення</h3>
                  <p className="text-xs text-black/40">
                    Платіж на суму <AmountDisplay amount={showLinkModal.amount} showSign={false} />
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-black/40">Оберіть замовлення</label>
                <select 
                  className="w-full bg-black/5 border-none rounded-xl p-3 text-sm outline-none appearance-none"
                  value={selectedOrderId || ''}
                  onChange={(e) => setSelectedOrderId(parseInt(e.target.value))}
                >
                  <option value="">-- Оберіть зі списку --</option>
                  {orders.filter(o => o.status !== 'Скасовано').map(o => (
                    <option key={o.id} value={o.id}>
                      #{o.id} — {o.customer.name} ({o.items.reduce((s, i) => s + i.qty * i.unitPrice, 0)} грн)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-4">
                <AppleButton 
                  variant="secondary" 
                  className="flex-1"
                  onClick={() => { setShowLinkModal(null); setSelectedOrderId(null); }}
                >
                  Скасувати
                </AppleButton>
                <AppleButton 
                  className="flex-1"
                  disabled={!selectedOrderId}
                  onClick={handleLink}
                >
                  Прив’язати
                </AppleButton>
              </div>
            </div>
          </AppleCard>
        </div>
      )}
    </div>
  );
}
