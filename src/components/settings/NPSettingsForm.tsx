import React, { useState, useEffect } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, Settings2 } from 'lucide-react';
import AppleCard from '../ui/AppleCard';
import AppleButton from '../ui/AppleButton';
import { appStore } from '../../store/appStore';
import { NPSettings } from '../../domain/types';

export default function NPSettingsForm() {
  const [adminTokenInput, setAdminTokenInput] = useState(appStore.getAdminToken());
  const [npApiKeyInput, setNpApiKeyInput] = useState('');
  const [hasNpApiKey, setHasNpApiKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean, message: string } | null>(null);
  const [isServerReady, setIsServerReady] = useState(appStore.isServerReady());
  
  const [config, setConfig] = useState<NPSettings>(appStore.getNPSettings());
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [senders, setSenders] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [citySearch, setCitySearch] = useState(config.citySenderName || '');
  const [cityResults, setCityResults] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);

  useEffect(() => {
    appStore.checkNpApiKey().then(setHasNpApiKey);
    const unsubscribe = appStore.subscribe(() => {
      setIsServerReady(appStore.isServerReady());
      setConfig(appStore.getNPSettings());
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (hasNpApiKey && senders.length === 0) {
      loadSenders();
    }
  }, [hasNpApiKey]);

  useEffect(() => {
    if (config.senderRef && contacts.length === 0) {
      loadContacts(config.senderRef);
    }
  }, [config.senderRef]);

  useEffect(() => {
    if (config.citySenderRef && warehouses.length === 0) {
      loadWarehouses(config.citySenderRef);
    }
  }, [config.citySenderRef]);

  useEffect(() => {
    if (citySearch.length >= 2 && citySearch !== config.citySenderName) {
      const timer = setTimeout(async () => {
        try {
          const results = await appStore.searchNPCities(citySearch);
          setCityResults(results);
        } catch (e) {
          console.error(e);
        }
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setCityResults([]);
    }
  }, [citySearch, config.citySenderName]);

  const handleSaveAdminToken = () => {
    appStore.setAdminToken(adminTokenInput);
    appStore.checkNpApiKey().then(setHasNpApiKey);
    alert('Admin Token збережено');
  };

  const handleSaveNpApiKey = async () => {
    if (!npApiKeyInput) return;
    try {
      const res = await fetch('/api/secrets/np', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': appStore.getAdminToken() || ''
        },
        body: JSON.stringify({ key: npApiKeyInput })
      });
      const data = await res.json();
      if (data.success) {
        setHasNpApiKey(true);
        setNpApiKeyInput('');
        alert('Ключ Nova Poshta встановлено');
        loadSenders();
      } else {
        alert('Помилка: ' + (data.errors?.[0] || 'Невідома помилка'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    }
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

  const handleRefreshWarehouses = async () => {
    if (!confirm('Ви впевнені? Це очистить кеш відділень. Завантаження нових даних може зайняти час.')) return;
    try {
      const res = await fetch('/api/np/cache/warehouses/refresh', {
        method: 'POST',
        headers: {
          'x-admin-token': appStore.getAdminToken() || ''
        }
      });
      const data = await res.json();
      if (data.success) {
        alert(`Кеш очищено: warehouses=${data.deletedWarehouses}, cities=${data.deletedCities}, streets=${data.deletedStreets}`);
        // Clear local cache and reload if city selected
        if (config.citySenderRef) {
          loadWarehouses(config.citySenderRef);
        }
      } else {
        alert('Помилка: ' + (data.errors?.[0] || 'Unknown error'));
      }
    } catch (e: any) {
      alert('Помилка: ' + e.message);
    }
  };

  const loadSenders = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await appStore.getNPCounterparties();
      if (!data || data.length === 0) {
        setError('Відправників не знайдено. Створіть відправника в кабінеті Нової Пошти.');
      }
      setSenders(data || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const loadContacts = async (senderRef: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await appStore.getNPContactPersons(senderRef);
      setContacts(data || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const loadWarehouses = async (cityRef: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await appStore.searchNPWarehouses(cityRef, '');
      setWarehouses(data || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveConfig = () => {
    appStore.updateNPSettings(config);
    alert('Налаштування збережено');
  };

  return (
    <div className="space-y-6">
      {!hasNpApiKey && (
        <div className="p-4 bg-yellow-50 text-yellow-700 rounded-xl text-sm font-medium flex items-start gap-3">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p>Спочатку збережіть ключ NP, щоб завантажити відправників та склади.</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6">


        <div className="space-y-2">
          <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Nova Poshta API Key</label>
          <div className="grid grid-cols-[1fr_auto] gap-4 items-center">
            <input 
              type="password" 
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none transition-all focus:ring-2 focus:ring-black/5" 
              placeholder={hasNpApiKey ? "Ключ встановлено (введіть новий для заміни)" : "Введіть API Key"}
              value={npApiKeyInput}
              onChange={(e) => setNpApiKeyInput(e.target.value)}
            />
            <AppleButton 
              onClick={handleSaveNpApiKey} 
              disabled={!isServerReady || !npApiKeyInput}
              className="h-14 min-w-[200px] px-6 flex items-center justify-center"
            >
              Зберегти ключ NP
            </AppleButton>
          </div>
          {hasNpApiKey && <p className="text-xs text-emerald-600 font-medium mt-1">Ключ: встановлено</p>}
        </div>

        <div className="pt-2 border-t border-black/5 flex gap-2">
          <AppleButton 
            variant="secondary" 
            onClick={handleTestNP} 
            className="flex-1 h-14 justify-center text-sm font-medium" 
            disabled={!isServerReady || !hasNpApiKey}
          >
            Тестувати з'єднання
          </AppleButton>
          <AppleButton 
            variant="secondary" 
            onClick={handleRefreshWarehouses} 
            className="flex-1 h-14 justify-center text-sm font-medium" 
            disabled={!isServerReady || !hasNpApiKey}
          >
            Оновити список відділень
          </AppleButton>
        </div>
        <p className="text-xs text-black/40 text-center">
          Список оновиться при наступному пошуку у замовленні (місто/відділення).
        </p>
          {testResult && (
            <div className={`mt-2 p-3 rounded-xl text-sm font-medium ${testResult.success ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
              {testResult.message}
            </div>
          )}
      </div>

      <div className="pt-6 border-t border-black/5 space-y-6">
        <h3 className="text-md font-semibold">Налаштування відправника</h3>
        
        {error && (
          <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm font-medium flex items-start gap-3">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Відправник</label>
            <select 
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              value={config.senderRef}
              onChange={(e) => {
                const sender = senders.find(s => s.Ref === e.target.value);
                setConfig({ 
                  ...config, 
                  senderRef: sender?.Ref || '', 
                  senderName: sender?.Description || '',
                  contactSenderRef: '',
                  contactSenderName: ''
                });
              }}
              disabled={!hasNpApiKey || isLoading || senders.length === 0}
            >
              <option value="">Оберіть відправника...</option>
              {senders.map(s => (
                <option key={s.Ref} value={s.Ref}>{s.Description}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Контактна особа</label>
            <select 
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              value={config.contactSenderRef}
              onChange={(e) => {
                const contact = contacts.find(c => c.Ref === e.target.value);
                setConfig({ 
                  ...config, 
                  contactSenderRef: contact?.Ref || '',
                  contactSenderName: contact?.Description || '',
                  senderPhone: contact?.Phones || config.senderPhone
                });
              }}
              disabled={!hasNpApiKey || !config.senderRef || isLoading || contacts.length === 0}
            >
              <option value="">Оберіть контактну особу...</option>
              {contacts.map(c => (
                <option key={c.Ref} value={c.Ref}>{c.Description} ({c.Phones})</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Телефон відправника</label>
            <input 
              type="text" 
              placeholder="+380..."
              value={config.senderPhone}
              onChange={(e) => {
                const val = e.target.value;
                const cleaned = val.replace(/[^\d+]/g, '');
                setConfig({ ...config, senderPhone: cleaned });
              }}
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              disabled={!hasNpApiKey}
            />
            {config.senderPhone && !/^\+?380\d{9}$/.test(config.senderPhone) && (
              <p className="text-[10px] text-red-500 mt-1">Формат: +380XXXXXXXXX</p>
            )}
          </div>

          <div className="space-y-1 relative">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Місто відправлення</label>
            <input 
              type="text" 
              placeholder="Почніть вводити назву міста..."
              value={citySearch}
              onChange={(e) => setCitySearch(e.target.value)}
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              disabled={!hasNpApiKey}
            />
            {cityResults.length > 0 && (
              <div className="absolute z-10 w-full mt-1 bg-white rounded-xl shadow-xl border border-black/5 max-h-60 overflow-y-auto custom-scrollbar">
                {cityResults.map(city => (
                  <button
                    key={city.Ref}
                    className="w-full text-left px-4 py-3 text-sm hover:bg-black/5 transition-colors border-b border-black/5 last:border-0"
                    onClick={() => {
                      setConfig({ 
                        ...config, 
                        citySenderRef: city.Ref, 
                        citySenderName: city.Description,
                        warehouseSenderRef: '',
                        warehouseSenderName: ''
                      });
                      setCitySearch(city.Description);
                      setCityResults([]);
                    }}
                  >
                    {city.Description}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Відділення відправлення</label>
            <select 
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              value={config.warehouseSenderRef}
              onChange={(e) => {
                const wh = warehouses.find(w => w.Ref === e.target.value);
                setConfig({ 
                  ...config, 
                  warehouseSenderRef: wh?.Ref || '',
                  warehouseSenderName: wh?.Description || ''
                });
              }}
              disabled={!hasNpApiKey || !config.citySenderRef || isLoading || warehouses.length === 0}
            >
              <option value="">Оберіть відділення...</option>
              {warehouses.map(w => (
                <option key={w.Ref} value={w.Ref}>{w.Description}</option>
              ))}
            </select>
          </div>

          <div className="p-3 bg-black/5 rounded-xl">
            <label className={`flex items-center gap-3 cursor-pointer ${!hasNpApiKey ? 'opacity-50' : ''}`}>
              <input 
                type="checkbox" 
                checked={config.sendFromAddress}
                onChange={(e) => setConfig({ ...config, sendFromAddress: e.target.checked })}
                className="w-4 h-4 rounded border-black/20 text-black focus:ring-black"
                disabled={!hasNpApiKey}
              />
              <span className="text-sm font-medium">Виклик кур'єра (відправка з адреси)</span>
            </label>
          </div>
        </div>

        <h3 className="text-md font-semibold pt-4 border-t border-black/5">Параметри за замовчуванням</h3>
        
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Тип вантажу</label>
              <select 
                className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                value={config.defaults.cargoType}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, cargoType: e.target.value } })}
                disabled={!hasNpApiKey}
              >
                <option value="Parcel">Посилка</option>
                <option value="Documents">Документи</option>
                <option value="Cargo">Вантаж</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Кількість місць</label>
              <input 
                type="number" 
                min="1" max="10"
                value={config.defaults.seatsAmount}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, seatsAmount: parseInt(e.target.value) || 1 } })}
                className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                disabled={!hasNpApiKey}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Платник доставки</label>
              <select 
                className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                value={config.defaults.deliveryPayerType}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, deliveryPayerType: e.target.value as any } })}
                disabled={!hasNpApiKey}
              >
                <option value="Sender">Відправник</option>
                <option value="Recipient">Одержувач</option>
                <option value="ThirdPerson">Третя особа</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Форма оплати</label>
              <select 
                className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                value={config.defaults.paymentMethod}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, paymentMethod: e.target.value as any } })}
                disabled={!hasNpApiKey}
              >
                <option value="Cash">Готівка</option>
                <option value="NonCash">Безготівковий розрахунок</option>
              </select>
            </div>
          </div>

          <div className={`p-3 bg-black/5 rounded-xl space-y-3 ${!hasNpApiKey ? 'opacity-50' : ''}`}>
            <label className="flex items-center gap-3 cursor-pointer">
              <input 
                type="checkbox" 
                checked={config.defaults.backwardDeliveryEnabled}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, backwardDeliveryEnabled: e.target.checked } })}
                className="w-4 h-4 rounded border-black/20 text-black focus:ring-black"
                disabled={!hasNpApiKey}
              />
              <span className="text-sm font-medium">Зворотня доставка (Накладений платіж)</span>
            </label>
            
            {config.defaults.backwardDeliveryEnabled && (
              <div className="space-y-4 pl-7">
                <div className="space-y-1">
                  <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Платник зворотньої доставки</label>
                  <select 
                    className="w-full h-14 bg-white border-none rounded-xl px-4 text-sm outline-none shadow-sm disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                    value={config.defaults.backwardDeliveryPayerType}
                    onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, backwardDeliveryPayerType: e.target.value as any } })}
                    disabled={!hasNpApiKey}
                  >
                    <option value="Sender">Відправник</option>
                    <option value="Recipient">Одержувач</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={config.defaults.controlPayment || false}
                      onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, controlPayment: e.target.checked } })}
                      className="w-4 h-4 rounded border-black/20 text-black focus:ring-black"
                      disabled={!hasNpApiKey}
                    />
                    <span className="text-sm font-medium">Контроль оплати</span>
                  </label>
                  <p className="text-[10px] text-black/40 leading-tight">
                    Якщо увімкнено, сума накладеного платежу буде автоматично розрахована як різниця між сумою замовлення та вже сплаченою сумою (включаючи FOP та Mono Acquiring).
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Оголошена вартість</label>
            <select 
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none mb-2 disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              value={config.defaults.declaredCostMode}
              onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, declaredCostMode: e.target.value as any } })}
              disabled={!hasNpApiKey}
            >
              <option value="items_total">Сума товарів у замовленні</option>
              <option value="fixed">Фіксована сума</option>
            </select>
            
            {config.defaults.declaredCostMode === 'fixed' && (
              <input 
                type="number" 
                placeholder="Введіть суму..."
                value={config.defaults.declaredCostFixed || ''}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, declaredCostFixed: parseInt(e.target.value) || null } })}
                className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                disabled={!hasNpApiKey}
              />
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Опис відправлення</label>
            <select 
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none mb-2 disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              value={config.defaults.descriptionMode}
              onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, descriptionMode: e.target.value as any } })}
              disabled={!hasNpApiKey}
            >
              <option value="name_qty">Назва товарів + кількість</option>
              <option value="sku_qty">Артикули товарів + кількість</option>
              <option value="fixed">Фіксований опис</option>
              <option value="template">Шаблон (змінні)</option>
            </select>
            
            {config.defaults.descriptionMode === 'fixed' && (
              <input 
                type="text" 
                placeholder="Введіть опис..."
                value={config.defaults.descriptionFixed || ''}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, descriptionFixed: e.target.value || null } })}
                className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                disabled={!hasNpApiKey}
              />
            )}

            {config.defaults.descriptionMode === 'template' && (
              <div className="space-y-2">
                <input 
                  type="text" 
                  placeholder="Напр: Замовлення #{{orderNumber}} - {{itemsSummary}}"
                  value={config.defaults.descriptionTemplate || ''}
                  onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, descriptionTemplate: e.target.value } })}
                  className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
                  disabled={!hasNpApiKey}
                />
                <p className="text-[10px] text-black/40">
                  Доступні змінні: <code className="bg-black/5 px-1 rounded">{"{{orderNumber}}"}</code>, <code className="bg-black/5 px-1 rounded">{"{{itemsSummary}}"}</code>
                </p>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Додаткова інформація про відправлення</label>
            <select 
              className="w-full h-14 bg-black/5 border-none rounded-xl px-4 text-sm outline-none disabled:opacity-50 transition-all focus:ring-2 focus:ring-black/5"
              value={config.defaults.additionalInfoMode}
              onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, additionalInfoMode: e.target.value as any } })}
              disabled={!hasNpApiKey}
            >
              <option value="none">Не передавати</option>
              <option value="sku_size">SKU + Розмір</option>
              <option value="name_size">Назва товару + Розмір</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className={`flex items-center gap-3 p-3 bg-black/5 rounded-xl cursor-pointer ${!hasNpApiKey ? 'opacity-50' : ''}`}>
              <input 
                type="checkbox" 
                checked={config.defaults.manualProcessingEnabled}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, manualProcessingEnabled: e.target.checked } })}
                className="w-4 h-4 rounded border-black/20 text-black focus:ring-black"
                disabled={!hasNpApiKey}
              />
              <span className="text-sm font-medium">Ручна обробка</span>
            </label>
            <label className={`flex items-center gap-3 p-3 bg-black/5 rounded-xl cursor-pointer ${!hasNpApiKey ? 'opacity-50' : ''}`}>
              <input 
                type="checkbox" 
                checked={config.defaults.packagingEnabled}
                onChange={(e) => setConfig({ ...config, defaults: { ...config.defaults, packagingEnabled: e.target.checked } })}
                className="w-4 h-4 rounded border-black/20 text-black focus:ring-black"
                disabled={!hasNpApiKey}
              />
              <span className="text-sm font-medium">Пакування</span>
            </label>
          </div>
        </div>

        <div className="pt-4 border-t border-black/5">
          <AppleButton onClick={handleSaveConfig} className="w-full h-14 justify-center text-sm font-medium" disabled={!hasNpApiKey}>
            Зберегти налаштування
          </AppleButton>
        </div>
      </div>
    </div>
  );
}
