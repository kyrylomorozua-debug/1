import { useState, useEffect } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import { Globe, CreditCard, Truck, Copy, RefreshCw, Terminal, Settings as SettingsIcon, CheckCircle2, Circle, Trash2, AlertTriangle, Plus, Settings2 } from 'lucide-react';
import { appStore } from '../store/appStore';
import { StatusConfig, OrderStatus, NPSettings } from '../domain/types';
import NPSettingsForm from '../components/settings/NPSettingsForm';

const ALL_STATUSES: OrderStatus[] = [
  'Нове', 'В роботі', 'На відправку', 'Відправлено', 'Завершено', 'Скасовано'
];

export default function Settings() {
  const [statusConfigs, setStatusConfigs] = useState<StatusConfig[]>([]);
  const [hasNpApiKey, setHasNpApiKey] = useState(false);
  const [adminTokenInput, setAdminTokenInput] = useState(appStore.getAdminToken());
  const [testResult, setTestResult] = useState<{ success: boolean, message: string } | null>(null);
  const [isServerReady, setIsServerReady] = useState(appStore.isServerReady());
  const [npConfig, setNpConfig] = useState<NPSettings>(appStore.getNPSettings());
  const [npOpen, setNpOpen] = useState(false);

  const [monoTokenInput, setMonoTokenInput] = useState('');
  const [hasMonoToken, setHasMonoToken] = useState(false);
  const [hasMonoAcquiringToken, setHasMonoAcquiringToken] = useState(false);
  const [monoAcquiringTokenInput, setMonoAcquiringTokenInput] = useState('');
  const [monoAutoMarkPaid, setMonoAutoMarkPaid] = useState(true);
  const [monoInvoiceCaption, setMonoInvoiceCaption] = useState('');
  const [isTestingMonoAcquiring, setIsTestingMonoAcquiring] = useState(false);
  const [isSyncingMono, setIsSyncingMono] = useState(false);
  const [monoAccounts, setMonoAccounts] = useState<any[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);

  const [wooConfig, setWooConfig] = useState({
    storeUrl: '',
    consumerKey: '',
    consumerSecret: '',
    webhookSecret: ''
  });
  const [hasWooConfig, setHasWooConfig] = useState(false);
  const [wooStoreId, setWooStoreId] = useState<string | null>(null);
  const [isSyncingWoo, setIsSyncingWoo] = useState(false);
  const [syncFromDate, setSyncFromDate] = useState('');
  const [logs, setLogs] = useState<{ timestamp: string, level: string, message: string }[]>([]);

  const [syncError, setSyncError] = useState<{type: string, message: string, isWarning?: boolean} | null>(null);

  useEffect(() => {
    setStatusConfigs(appStore.getStatusConfigs());
    appStore.checkNpApiKey().then(setHasNpApiKey);
    
    // Check Monobank token
    appStore.checkMonoToken().then(setHasMonoToken);
    appStore.checkMonoAcquiringToken().then(setHasMonoAcquiringToken);
    appStore.getMonoAutoMarkPaid().then(setMonoAutoMarkPaid);
    appStore.getMonoInvoiceCaption().then(setMonoInvoiceCaption);
    appStore.getMonoAccountId().then(id => {
      if (id) setSelectedAccountId(id);
    });

    // Check WooCommerce config
    appStore.checkWooSecrets().then(data => {
      setHasWooConfig(data.configured);
      if (data.storeUrl) setWooConfig(prev => ({ ...prev, storeUrl: data.storeUrl }));
      if (data.storeId) setWooStoreId(data.storeId);
    });

    fetchLogs();
    const interval = setInterval(fetchLogs, 3000);

    const unsubscribe = appStore.subscribe(() => {
      setIsServerReady(appStore.isServerReady());
      setNpConfig(appStore.getNPSettings());
    });

    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, []);

  const handleSaveAdminToken = () => {
    appStore.setAdminToken(adminTokenInput);
    appStore.checkNpApiKey().then(setHasNpApiKey);
    alert('Admin Token збережено');
  };

  const handleTestNP = async () => {
    setTestResult(null);
    try {
      await appStore.callNP('Common', 'getServiceTypes', {});
      setTestResult({ success: true, message: 'З\'єднання успішне' });
    } catch (e: any) {
      setTestResult({ success: false, message: e.message });
    }
  };

  const handleSaveMonoToken = async () => {
    if (!monoTokenInput) return;
    try {
      const data = await appStore.saveMonoToken(monoTokenInput);
      if (data.success) {
        setHasMonoToken(true);
        setMonoTokenInput('');
        alert('Токен Monobank встановлено');
      } else {
        alert('Помилка: ' + (data.errors?.[0] || 'Невідома помилка'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    }
  };

  const handleSaveMonoAcquiringToken = async () => {
    if (!monoAcquiringTokenInput) return;
    try {
      const data = await appStore.saveMonoAcquiringToken(monoAcquiringTokenInput);
      if (data.success) {
        setHasMonoAcquiringToken(true);
        setMonoAcquiringTokenInput('');
        alert('Токен еквайрингу Monobank встановлено');
      } else {
        alert('Помилка: ' + (data.errors?.[0] || 'Невідома помилка'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    }
  };

  const handleTestMonoAcquiring = async () => {
    setIsTestingMonoAcquiring(true);
    try {
      const data = await appStore.testMonoAcquiringToken();
      if (data.success) {
        alert('З\'єднання успішне! Публічний ключ отримано.');
      } else {
        alert('Помилка: ' + (data.error || 'Невідома помилка'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    } finally {
      setIsTestingMonoAcquiring(false);
    }
  };

  const handleToggleMonoAutoMarkPaid = async (checked: boolean) => {
    try {
      const data = await appStore.setMonoAutoMarkPaid(checked);
      if (data.success) {
        setMonoAutoMarkPaid(checked);
      }
    } catch (e: any) {
      alert('Помилка збереження налаштування: ' + e.message);
    }
  };

  const handleSaveMonoInvoiceCaption = async () => {
    try {
      await appStore.setMonoInvoiceCaption(monoInvoiceCaption);
      alert('Налаштування збережено');
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    }
  };

  const handleLoadAccounts = async () => {
    setIsLoadingAccounts(true);
    try {
      const data = await appStore.getMonoAccounts();
      if (data.accounts) {
        setMonoAccounts(data.accounts);
        // If we have a selected account, check if it's in the list
        // If not, maybe select the first UAH account
        if (!selectedAccountId) {
          const uahAccount = data.accounts.find((a: any) => a.currencyCode === 980);
          if (uahAccount) setSelectedAccountId(uahAccount.id);
        }
      } else {
        alert('Не вдалося отримати рахунки: ' + (data.error || 'Unknown error'));
      }
    } catch (e: any) {
      // Handle specific error messages from server
      let msg = e.message;
      if (msg.includes('Unauthorized')) msg = 'Некоректний ADMIN_TOKEN або немає доступу';
      else if (msg.includes('Invalid Monobank token')) msg = 'Некоректний API-ключ Monobank';
      else if (msg.includes('Too many requests')) msg = 'Занадто багато запитів. Спробуйте пізніше.';
      
      alert('Помилка: ' + msg);
    } finally {
      setIsLoadingAccounts(false);
    }
  };

  const handleSaveAccount = async () => {
    if (!selectedAccountId) return;
    try {
      const data = await appStore.saveMonoAccountId(selectedAccountId);
      if (data.success) {
        alert('Рахунок збережено');
      } else {
        alert('Помилка: ' + (data.errors?.[0] || 'Невідома помилка'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    }
  };

  const handleSyncMono = async () => {
    setIsSyncingMono(true);
    try {
      const data = await appStore.syncMonobank(31, selectedAccountId);
      if (data.success) {
        // Notification for new payments is handled in appStore.importBankTransactions
        // We show a generic success message if no new payments were found.
        const newCount = data.newPaymentsCount || data.statements?.length || 0;
        if (newCount === 0) {
          appStore.addNotification({
            type: 'info',
            title: 'Синхронізація Monobank завершена',
            message: 'Нових платежів не знайдено.'
          });
        }
      } else {
        appStore.addNotification({
          type: 'info',
          title: 'Помилка синхронізації Monobank',
          message: data.errors?.[0] || 'Невідома помилка'
        });
      }
    } catch (e: any) {
      appStore.addNotification({
        type: 'info',
        title: 'Критична помилка синхронізації',
        message: e.message
      });
    } finally {
      setIsSyncingMono(false);
    }
  };

  const handleSaveWooSecrets = async () => {
    if (!wooConfig.storeUrl || !wooConfig.consumerKey || !wooConfig.consumerSecret) {
      alert('Будь ласка, заповніть URL, Key та Secret');
      return;
    }
    try {
      const data = await appStore.saveWooSecrets(wooConfig);
      if (data.success) {
        setHasWooConfig(true);
        setWooConfig(prev => ({ ...prev, consumerKey: '', consumerSecret: '', webhookSecret: '' }));
        alert('Налаштування WooCommerce збережено');
      } else {
        alert('Помилка: ' + (data.errors?.[0] || 'Невідома помилка'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    }
  };

  const handlePurgeOtherStore = async () => {
    if (!confirm('Ви впевнені, що хочете видалити всі замовлення та товари з інших магазинів?')) return;
    try {
      const res = await fetch('/api/admin/purge-other-store', {
        method: 'POST',
        headers: { 'x-admin-token': appStore.getAdminToken() || '' }
      });
      const data = await res.json();
      if (data.success) {
        alert(`Очищено: ${data.deletedOrders} замовлень, ${data.deletedProducts} товарів.`);
      } else {
        alert('Помилка: ' + data.errors?.join(', '));
      }
    } catch (e: any) {
      alert('Помилка очищення: ' + e.message);
    }
  };

  const fetchLogs = async () => {
    try {
      const response = await fetch('/api/system/logs', {
        headers: { 'x-admin-token': appStore.getAdminToken() || '' }
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setLogs(data.logs);
        }
      } else {
        console.error('Failed to fetch logs', response.statusText);
      }
    } catch (e) {
      console.error('Failed to fetch logs', e);
    }
  };

  const handleSyncWooAction = async (type: 'products' | 'orders', mode: 'all' | 'new' | 'from-date') => {
    setSyncError(null);
    setIsSyncingWoo(true);
    
    try {
      const endpoint = `/api/woo/sync/${type}/${mode}`;
      const body = mode === 'from-date' ? JSON.stringify({ after: syncFromDate }) : undefined;
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': appStore.getAdminToken() || ''
        },
        body
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const imported = data.imported || 0;
        const updated = data.updated || 0;
        
        appStore.addNotification({
          type: type === 'products' ? 'product' : 'order',
          title: `Синхронізація ${type === 'products' ? 'товарів' : 'замовлень'} завершена`,
          message: `Імпортовано: ${imported}, Оновлено: ${updated}. Всього: ${data.totalSynced}`
        });
      } else {
        let errorMessage = `${data.status || response.status}: ${data.message || data.error || 'Unknown error'}`;
        setSyncError({ type, message: errorMessage, isWarning: false });
        appStore.addNotification({
          type: 'info',
          title: `Помилка синхронізації ${type === 'products' ? 'товарів' : 'замовлень'}`,
          message: errorMessage
        });
      }
    } catch (e: any) {
      console.error('Sync error', e);
      setSyncError({ type, message: `Network error: ${e.message}`, isWarning: false });
    } finally {
      setIsSyncingWoo(false);
      fetchLogs();
    }
  };

  const toggleFinal = (name: OrderStatus) => {
    const config = statusConfigs.find(c => c.name === name);
    if (config) {
      const newVal = !config.isFinal;
      appStore.updateStatusConfig(name, newVal);
      setStatusConfigs(appStore.getStatusConfigs());
    }
  };

  const handleDeleteStatus = (name: OrderStatus) => {
    const result = appStore.removeStatusConfig(name);
    if (result.success) {
      setStatusConfigs(appStore.getStatusConfigs());
    } else {
      alert(result.message);
    }
  };

  const handleAddStatus = (name: OrderStatus) => {
    appStore.addStatusConfig(name);
    setStatusConfigs(appStore.getStatusConfigs());
  };

  const missingStatuses = ALL_STATUSES.filter(s => !statusConfigs.some(c => c.name === s));

  const copyLogsToClipboard = () => {
    const logText = logs.map(log => `[${log.timestamp}] [${log.level}] ${log.message}`).join('\n');
    navigator.clipboard.writeText(logText).then(() => {
      alert('Логи скопійовано в буфер обміну');
    }).catch(err => {
      console.error('Failed to copy logs: ', err);
      alert('Не вдалося скопіювати логи');
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Налаштування</h1>

      <AppleCard className="p-6 space-y-6 md:col-span-2">
        <div className="flex items-center gap-2">
          <Settings2 size={20} className="text-black/40" />
          <h2 className="text-lg font-semibold">Доступ до API</h2>
        </div>
        <div className="space-y-1">
          <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">ADMIN TOKEN</label>
          <div className="flex gap-2">
            <input 
              type="password" 
              placeholder="Введіть токен"
              value={adminTokenInput}
              onChange={(e) => setAdminTokenInput(e.target.value)}
              className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
            />
            <AppleButton onClick={handleSaveAdminToken} disabled={!isServerReady}>
              Зберегти
            </AppleButton>
          </div>
        </div>
      </AppleCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <AppleCard className="p-6 space-y-6">
          <div className="flex items-center gap-2">
            <SettingsIcon size={20} className="text-black/40" />
            <h2 className="text-lg font-semibold">Статуси замовлень</h2>
          </div>
          <div className="space-y-3">
            <p className="text-xs text-black/40">
              Позначте статуси як "Фінальні", щоб заблокувати зміну платежів у завершених замовленнях.
            </p>
            <p className="text-[10px] text-amber-600 font-medium bg-amber-50 p-2 rounded-lg flex items-center gap-2">
              <AlertTriangle size={12} />
              Усі статуси, яких немає тут, вважаються НЕ фінальними.
            </p>
            
            <div className="space-y-2">
              {statusConfigs.map((config) => {
                const isUsed = appStore.isStatusUsed(config.name);
                return (
                  <div key={config.name} className="flex items-center justify-between p-3 bg-black/5 rounded-xl group">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium">{config.name}</span>
                      {isUsed && <span className="text-[9px] text-black/20 font-bold uppercase">Використовується</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => toggleFinal(config.name)}
                        className={`flex items-center gap-2 px-3 py-1 rounded-lg transition-all ${
                          config.isFinal ? 'bg-emerald-100 text-emerald-600' : 'bg-black/5 text-black/40'
                        }`}
                      >
                        {config.isFinal ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                        <span className="text-[10px] font-bold uppercase tracking-wider">
                          {config.isFinal ? 'Фінальний' : 'Активний'}
                        </span>
                      </button>
                      <button 
                        onClick={() => handleDeleteStatus(config.name)}
                        disabled={isUsed}
                        className={`p-2 rounded-lg transition-all ${
                          isUsed ? 'text-black/10 cursor-not-allowed' : 'text-red-400 hover:bg-red-50'
                        }`}
                        title={isUsed ? "Неможливо видалити статус, що використовується" : "Видалити конфігурацію"}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {missingStatuses.length > 0 && (
              <div className="pt-4 border-t border-black/5">
                <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-2">Додати статус до налаштувань</p>
                <div className="flex flex-wrap gap-2">
                  {missingStatuses.map(s => (
                    <button
                      key={s}
                      onClick={() => handleAddStatus(s)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 text-black/60 text-[10px] font-bold uppercase hover:bg-black/10 transition-all"
                    >
                      <Plus size={12} />
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </AppleCard>

        <AppleCard className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">WooCommerce API</h2>
            </div>
            <div className="flex items-center gap-2">
              {hasWooConfig && wooStoreId && (
                <span className="text-[10px] font-bold uppercase tracking-wider text-black/40 bg-black/5 px-2 py-1 rounded-md">
                  ID: {wooStoreId}
                </span>
              )}
              {hasWooConfig ? (
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-100 px-2 py-1 rounded-md">
                  Ключі встановлено
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600 bg-red-100 px-2 py-1 rounded-md">
                  Не налаштовано
                </span>
              )}
            </div>
          </div>
          
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">URL магазину</label>
              <input 
                type="text" 
                placeholder="https://myshop.com" 
                value={wooConfig.storeUrl}
                onChange={(e) => setWooConfig({ ...wooConfig, storeUrl: e.target.value })}
                className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Consumer Key</label>
              <input 
                type="password" 
                placeholder={hasWooConfig ? "Встановлено (введіть для зміни)" : "ck_xxxxxxxxxxxxxxxxxxxxxxxx"}
                value={wooConfig.consumerKey}
                onChange={(e) => setWooConfig({ ...wooConfig, consumerKey: e.target.value })}
                className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Consumer Secret</label>
              <input 
                type="password" 
                placeholder={hasWooConfig ? "Встановлено (введіть для зміни)" : "cs_xxxxxxxxxxxxxxxxxxxxxxxx"}
                value={wooConfig.consumerSecret}
                onChange={(e) => setWooConfig({ ...wooConfig, consumerSecret: e.target.value })}
                className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Webhook Secret (optional)</label>
              <input 
                type="password" 
                placeholder="Для перевірки підпису"
                value={wooConfig.webhookSecret}
                onChange={(e) => setWooConfig({ ...wooConfig, webhookSecret: e.target.value })}
                className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
              />
            </div>

            <div className="pt-2 space-y-2">
              <AppleButton className="w-full py-2" onClick={handleSaveWooSecrets} disabled={!isServerReady}>
                Зберегти налаштування
              </AppleButton>
              
              {hasWooConfig && (
                <button 
                  onClick={handlePurgeOtherStore}
                  className="w-full bg-red-50 text-red-600 rounded-xl py-2 text-sm font-medium hover:bg-red-100 transition-colors"
                >
                  Очистити дані інших магазинів
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-black/5 space-y-6">
              <h3 className="text-sm font-semibold pt-2">Синхронізація</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Orders Sync Column */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 mb-1">
                    <RefreshCw size={14} className="text-black/40" />
                    <span className="text-xs font-bold uppercase tracking-wider text-black/40">Замовлення</span>
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    <AppleButton 
                      variant="secondary" 
                      className="text-[10px] py-2"
                      onClick={() => handleSyncWooAction('orders', 'all')}
                      disabled={!hasWooConfig || isSyncingWoo}
                    >
                      Оновити всі замовлення
                    </AppleButton>
                    
                    <AppleButton 
                      variant="secondary" 
                      className="text-[10px] py-2"
                      onClick={() => handleSyncWooAction('orders', 'new')}
                      disabled={!hasWooConfig || isSyncingWoo}
                    >
                      Завантажити нові замовлення
                    </AppleButton>
                  </div>

                  <div className="pt-2 space-y-2">
                    <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">З якої дати</label>
                    <div className="flex gap-2">
                      <input 
                        type="datetime-local" 
                        value={syncFromDate}
                        onChange={(e) => setSyncFromDate(e.target.value)}
                        className="flex-1 bg-black/5 border-none rounded-xl px-3 py-2 text-xs outline-none" 
                      />
                      <AppleButton 
                        variant="secondary"
                        className="text-[10px] px-3"
                        onClick={() => handleSyncWooAction('orders', 'from-date')}
                        disabled={!hasWooConfig || isSyncingWoo || !syncFromDate}
                      >
                        Завантажити
                      </AppleButton>
                    </div>
                  </div>
                  
                  {syncError && syncError.type === 'orders' && (
                    <div className="p-3 rounded-xl bg-red-50 text-red-600 text-[10px] font-medium">
                      <p className="font-bold">Помилка:</p>
                      <p className="break-all">{syncError.message}</p>
                    </div>
                  )}
                </div>

                {/* Products Sync Column */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 mb-1">
                    <RefreshCw size={14} className="text-black/40" />
                    <span className="text-xs font-bold uppercase tracking-wider text-black/40">Товари</span>
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    <AppleButton 
                      variant="secondary" 
                      className="text-[10px] py-2"
                      onClick={() => handleSyncWooAction('products', 'all')}
                      disabled={!hasWooConfig || isSyncingWoo}
                    >
                      Оновити всі товари
                    </AppleButton>
                    
                    <AppleButton 
                      variant="secondary" 
                      className="text-[10px] py-2"
                      onClick={() => handleSyncWooAction('products', 'new')}
                      disabled={!hasWooConfig || isSyncingWoo}
                    >
                      Завантажити нові товари
                    </AppleButton>
                  </div>

                  {syncError && syncError.type === 'products' && (
                    <div className="p-3 rounded-xl bg-red-50 text-red-600 text-[10px] font-medium">
                      <p className="font-bold">Помилка:</p>
                      <p className="break-all">{syncError.message}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-black/5 p-4 rounded-2xl">
                <p className="text-[10px] text-black/40 leading-relaxed">
                  <AlertTriangle size={10} className="inline mr-1 mb-0.5" />
                  Усі параметри пагінації та затримок (Throttling) налаштовані автоматично на сервері для безпечної роботи з API WooCommerce.
                </p>
              </div>
            </div>
          </div>
        </AppleCard>

        <AppleCard className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">Monobank</h2>
            </div>
            <div className="flex items-center gap-2">
              {hasMonoToken ? (
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-100 px-2 py-1 rounded-md">
                  Токен налаштовано
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600 bg-red-100 px-2 py-1 rounded-md">
                  Токен відсутній
                </span>
              )}
            </div>
          </div>
          
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">FOP Token</label>
              <div className="flex gap-2">
                <input 
                  type="password" 
                  placeholder={hasMonoToken ? "Токен встановлено (введіть новий для заміни)" : "Введіть токен"}
                  value={monoTokenInput}
                  onChange={(e) => setMonoTokenInput(e.target.value)}
                  className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
                />
                <AppleButton onClick={handleSaveMonoToken} disabled={!isServerReady || !monoTokenInput}>
                  Зберегти
                </AppleButton>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Рахунок (Account)</label>
              <div className="flex gap-2">
                <select 
                  className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none appearance-none"
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  disabled={monoAccounts.length === 0}
                >
                  <option value="">{monoAccounts.length === 0 ? 'Спочатку завантажте рахунки' : '-- Оберіть рахунок --'}</option>
                  {monoAccounts.map(acc => (
                    <option key={acc.id} value={acc.id}>
                      {acc.type} ({acc.currencyCode === 980 ? 'UAH' : acc.currencyCode}) - {acc.maskedPan ? acc.maskedPan[0] : acc.iban} ({acc.balance / 100} грн)
                    </option>
                  ))}
                </select>
                <AppleButton 
                  variant="secondary"
                  onClick={handleLoadAccounts} 
                  disabled={!hasMonoToken || isLoadingAccounts}
                >
                  {isLoadingAccounts ? <RefreshCw size={14} className="animate-spin" /> : 'Завантажити'}
                </AppleButton>
                <AppleButton onClick={handleSaveAccount} disabled={!selectedAccountId}>
                  Зберегти
                </AppleButton>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Імпорт з дати</label>
              <input type="date" className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" />
            </div>

            <div className="pt-2">
              <AppleButton 
                variant="secondary" 
                className="w-full flex items-center justify-center gap-2 py-2"
                onClick={handleSyncMono}
                disabled={!hasMonoToken || isSyncingMono || !selectedAccountId}
              >
                <RefreshCw size={14} className={isSyncingMono ? 'animate-spin' : ''} />
                <span>Синхронізувати виписку</span>
              </AppleButton>
            </div>

            <div className="pt-4 border-t border-black/5 space-y-4">
              <h3 className="text-sm font-semibold">Plata by Mono (Еквайринг)</h3>
              
              <div className="space-y-1">
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Acquiring Token</label>
                <div className="flex gap-2">
                  <input 
                    type="password" 
                    placeholder={hasMonoAcquiringToken ? "Токен встановлено (введіть новий для заміни)" : "Введіть токен еквайрингу"}
                    value={monoAcquiringTokenInput}
                    onChange={(e) => setMonoAcquiringTokenInput(e.target.value)}
                    className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
                  />
                  <AppleButton onClick={handleSaveMonoAcquiringToken} disabled={!isServerReady || !monoAcquiringTokenInput}>
                    Зберегти
                  </AppleButton>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Invoice caption</label>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="Замовлення #{{orderNumber}} — THE OTHERS"
                    value={monoInvoiceCaption}
                    onChange={(e) => setMonoInvoiceCaption(e.target.value)}
                    className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
                  />
                  <AppleButton onClick={handleSaveMonoInvoiceCaption} disabled={!isServerReady}>
                    Зберегти
                  </AppleButton>
                </div>
                <p className="text-[10px] text-black/40">Використовуйте {'{{orderNumber}}'} для підстановки номера замовлення.</p>
              </div>

              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Автоматично відмічати замовлення як оплачені</label>
                <input 
                  type="checkbox" 
                  checked={monoAutoMarkPaid}
                  onChange={(e) => handleToggleMonoAutoMarkPaid(e.target.checked)}
                  className="w-4 h-4 rounded border-black/10 text-black focus:ring-black"
                />
              </div>

              <AppleButton 
                variant="secondary" 
                className="w-full flex items-center justify-center gap-2 py-2"
                onClick={handleTestMonoAcquiring}
                disabled={!hasMonoAcquiringToken || isTestingMonoAcquiring}
              >
                <RefreshCw size={14} className={isTestingMonoAcquiring ? 'animate-spin' : ''} />
                <span>Тестувати токен еквайрингу</span>
              </AppleButton>
            </div>
          </div>
        </AppleCard>

        <AppleCard className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">Nova Poshta API</h2>
            </div>
            <div>
              {hasNpApiKey ? (
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-100 px-2 py-1 rounded-md">
                  Налаштовано
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600 bg-red-100 px-2 py-1 rounded-md">
                  Не налаштовано
                </span>
              )}
            </div>
          </div>
          
          <p className="text-sm text-black/60">
            Налаштуйте API ключ, відправника та параметри доставки для автоматичного створення ТТН.
          </p>

          <div className="flex justify-center pt-2">
            <AppleButton onClick={() => setNpOpen(true)}>
              Налаштувати
            </AppleButton>
          </div>
        </AppleCard>

        {npOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto flex flex-col">
              <div className="flex justify-between items-center p-6 border-b border-black/5 sticky top-0 bg-white z-10">
                <h2 className="text-xl font-semibold">Налаштування Nova Poshta</h2>
                <AppleButton variant="secondary" onClick={() => setNpOpen(false)}>
                  Закрити
                </AppleButton>
              </div>
              <div className="p-6">
                <NPSettingsForm />
              </div>
            </div>
          </div>
        )}

        <AppleCard className="p-6 flex flex-col">
          <h2 className="text-lg font-semibold mb-4">Джерела замовлень</h2>
          <div className="flex-1 overflow-y-auto max-h-40 custom-scrollbar pr-2 space-y-2">
            {['WooCommerce', 'Viber', 'Telegram', 'Instagram', 'OLX', 'Prom.ua', 'Rozetka'].map((source) => (
              <div key={source} className="flex items-center justify-between p-3 bg-black/5 rounded-xl">
                <span className="text-sm font-medium">{source}</span>
                <span className="text-[10px] text-green-600 font-bold uppercase">Активно</span>
              </div>
            ))}
          </div>
        </AppleCard>

        <AppleCard className="p-6 md:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">WooCommerce Webhooks</h2>
            <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Вставте ці URL в налаштування WooCommerce</p>
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Order Webhook</label>
                <button 
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/api/webhooks/woocommerce/order`);
                    alert('Скопійовано');
                  }}
                  className="p-1 hover:bg-black/5 rounded transition-colors"
                >
                  <Copy size={12} className="text-black/40" />
                </button>
              </div>
              <code className="block bg-black/5 p-3 rounded-xl text-[10px] text-black/60 break-all">
                {window.location.origin}/api/webhooks/woocommerce/order
              </code>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Product Webhook</label>
                <button 
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/api/webhooks/woocommerce/product`);
                    alert('Скопійовано');
                  }}
                  className="p-1 hover:bg-black/5 rounded transition-colors"
                >
                  <Copy size={12} className="text-black/40" />
                </button>
              </div>
              <code className="block bg-black/5 p-3 rounded-xl text-[10px] text-black/60 break-all">
                {window.location.origin}/api/webhooks/woocommerce/product
              </code>
            </div>
          </div>
        </AppleCard>

        <AppleCard className="p-6 md:col-span-2 !bg-[#111827] !text-[#e5e7eb] font-mono text-xs rounded-2xl shadow-xl">
          <div className="flex items-center justify-between mb-4 text-gray-400">
            <div className="flex items-center gap-2">
              <Terminal size={14} />
              <span className="uppercase tracking-widest font-bold">Системні логи</span>
            </div>
            <button 
              onClick={copyLogsToClipboard}
              className="p-1.5 hover:bg-gray-700 rounded-md transition-colors"
              title="Copy logs"
            >
              <Copy size={12} />
            </button>
          </div>
          <div className="space-y-1 max-h-48 overflow-y-auto custom-scrollbar pr-2">
            {logs.map((log, i) => (
              <p key={i}>
                <span className="text-gray-500">[{log.timestamp}]</span>
                <span className={`font-bold mx-2 ${
                  log.level === 'ERROR' ? 'text-[#ef4444]' : 
                  log.level === 'SUCCESS' ? 'text-[#22c55e]' : 
                  log.level === 'WARN' ? 'text-[#f59e0b]' : 
                  'text-[#60a5fa]'
                }`}>
                  [{log.level}]
                </span>
                <span className="text-[#e5e7eb]">{log.message}</span>
              </p>
            ))}
          </div>
        </AppleCard>
      </div>
    </div>
  );
}
