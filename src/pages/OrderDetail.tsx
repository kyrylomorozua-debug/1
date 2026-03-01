import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useState, useEffect, MouseEvent, useMemo } from 'react';
import AppleCard from '../components/ui/AppleCard';
import AppleButton from '../components/ui/AppleButton';
import DataTableShell from '../components/ui/DataTableShell';
import AmountDisplay from '../components/ui/AmountDisplay';
import { ChevronLeft, Package, User, CreditCard, Truck, Box, AlertCircle, Trash2, Plus, Link as LinkIcon, AlertTriangle, RefreshCw, CheckCircle2, Copy, ChevronRight, Printer, FileText, RotateCcw, X, Search } from 'lucide-react';
import { appStore } from '../store/appStore';
import { Order, Reservation, OrderStatus, Product, BankTransaction, StatusConfig, ProductionOrder, ProductionStatus, Worker, LinkedDocument } from '../domain/types';

const statuses: OrderStatus[] = [
  'Нове', 'В роботі', 'На відправку', 'Відправлено', 'Завершено', 'Скасовано'
];

const statusColors: Record<string, string> = {
  'Нове': 'bg-amber-100 text-amber-600',
  'В роботі': 'bg-blue-100 text-blue-600',
  'На відправку': 'bg-indigo-100 text-indigo-600',
  'Відправлено': 'bg-purple-100 text-purple-600',
  'Завершено': 'bg-emerald-100 text-emerald-600',
  'Скасовано': 'bg-red-100 text-red-600',
};

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [order, setOrder] = useState<Order | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [payments, setPayments] = useState<BankTransaction[]>([]);
  const [unlinkedPayments, setUnlinkedPayments] = useState<BankTransaction[]>([]);
  const [statusConfigs, setStatusConfigs] = useState<StatusConfig[]>([]);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Logistics edit state
  const [logisticsForm, setLogisticsForm] = useState({
    npCityRef: '',
    npCityName: '',
    npWarehouseRef: '',
    npWarehouseName: '',
    isAddressDelivery: false,
    npStreetRef: '',
    npStreetName: '',
    npHouse: '',
    npFlat: ''
  });
  const [cityQueryInput, setCityQueryInput] = useState('');
  const [cityResults, setCityResults] = useState<any[]>([]);
  const [warehouseSearch, setWarehouseSearch] = useState('');
  const [isWarehouseDropdownOpen, setIsWarehouseDropdownOpen] = useState(false);
  const [warehouseResults, setWarehouseResults] = useState<any[]>([]);
  const [streetSearch, setStreetSearch] = useState('');
  const [streetResults, setStreetResults] = useState<any[]>([]);
  
  const [selectedCity, setSelectedCity] = useState<{Ref: string, Description: string} | null>(null);
  const [deliveryType, setDeliveryType] = useState<'branch' | 'postomat' | 'all'>('branch');
  const [isNPBusy, setIsNPBusy] = useState(false);
  const [isSavingLogistics, setIsSavingLogistics] = useState(false);
  const [showSavedMessage, setShowSavedMessage] = useState(false);
  const [copyToast, setCopyToast] = useState(false);
  const [showManualTTNModal, setShowManualTTNModal] = useState(false);
  const [manualTTN, setManualTTN] = useState('');
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isServerReady, setIsServerReady] = useState(appStore.isServerReady());

  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [npConfig, setNpConfig] = useState(appStore.getNPSettings());
  const [linkedDocuments, setLinkedDocuments] = useState<LinkedDocument[]>([]);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [addItemSearch, setAddItemSearch] = useState('');
  const [addItemResults, setAddItemResults] = useState<Product[]>([]);
  const [isSearchingProducts, setIsSearchingProducts] = useState(false);

  useEffect(() => {
    refresh();
    const unsubscribe = appStore.subscribe(() => {
      setIsServerReady(appStore.isServerReady());
      setNpConfig(appStore.getNPSettings());
    });
    return () => unsubscribe();
  }, [id]);

  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [customerForm, setCustomerForm] = useState({ name: '', phone: '', email: '', city: '' });
  
  const refresh = async () => {
    if (id) {
      try {
        const [orderRes, resRes, prodRes, payRes, statusRes, workersRes] = await Promise.all([
          fetch(`/api/orders/${id}`),
          fetch('/api/reservations'),
          fetch('/api/products'),
          fetch('/api/bank-transactions'),
          // These might still be in appStore state as they are small
          Promise.resolve(appStore.getStatusConfigs()),
          Promise.resolve(appStore.getWorkers())
        ]);

        if (orderRes.ok) {
          const data = await orderRes.json();
          if (data.success) {
            const o = data.order;

            // Auto-resolve NP if needed (client-side trigger for server-side resolve)
            if ((o.npCityName && !o.npCityRef) || (o.npCityRef && o.npWarehouseName && !o.npWarehouseRef)) {
               try {
                 const resolveRes = await fetch(`/api/orders/${o.id}/resolve-np`, { method: 'POST' });
                 if (resolveRes.ok) {
                   const resolveData = await resolveRes.json();
                   if (resolveData.success && resolveData.changed) {
                     Object.assign(o, resolveData.order);
                   }
                 }
               } catch (e) {
                 console.error("Auto-resolve failed", e);
               }
            }

            setOrder({...o});
            
            // Fetch linked documents
            try {
              const docs = await appStore.getLinkedDocuments(o.id);
              setLinkedDocuments(docs);
            } catch (e) {
              console.error("Failed to fetch linked docs", e);
            }

            setCustomerForm({
              name: o.customer.name,
              phone: o.customer.phone,
              email: o.customer.email,
              city: o.customer.city
            });
            setLogisticsForm({
              npCityRef: o.delivery?.cityRef || o.npCityRef || '',
              npCityName: o.delivery?.cityName || o.npCityName || '',
              npWarehouseRef: o.delivery?.warehouseRef || o.npWarehouseRef || '',
              npWarehouseName: o.delivery?.warehouseName || o.npWarehouseName || '',
              isAddressDelivery: o.delivery?.isAddressDelivery || o.isAddressDelivery || false,
              npStreetRef: o.delivery?.streetRef || o.npStreetRef || '',
              npStreetName: o.delivery?.streetName || o.npStreetName || '',
              npHouse: o.delivery?.house || o.npHouse || '',
              npFlat: o.delivery?.flat || o.npFlat || ''
            });
            setCityQueryInput(o.delivery?.cityName || o.npCityName || '');
            setSelectedCity(o.delivery?.cityRef || o.npCityRef ? {
              Ref: o.delivery?.cityRef || o.npCityRef || '',
              Description: o.delivery?.cityName || o.npCityName || ''
            } : null);
            setWarehouseSearch(o.delivery?.warehouseName || o.npWarehouseName || '');
            setStreetSearch(o.delivery?.streetName || o.npStreetName || '');
            
            if (o.delivery?.deliveryType) {
              setDeliveryType(o.delivery.deliveryType);
            } else if (o.npWarehouseName?.toLowerCase().includes('поштомат')) {
              setDeliveryType('postomat');
            } else {
              setDeliveryType('branch');
            }

            // Filter reservations
            if (resRes.ok) {
              const resData = await resRes.json();
              if (resData.success) setReservations(resData.reservations.filter((r: any) => r.orderId === o.id));
            }

            // Set products
            if (prodRes.ok) {
              const prodData = await prodRes.json();
              if (prodData.success) setProducts(prodData.products);
            }

            // Set payments
            if (payRes.ok) {
              const payData = await payRes.json();
              if (payData.success) {
                setPayments(payData.transactions.filter((t: any) => t.linkedOrderId === o.id || t.linkedOrderId?.toString() === o.id.toString()));
                setUnlinkedPayments(payData.transactions.filter((t: any) => !t.linkedOrderId || t.linkedOrderId?.toString() === o.id.toString()));
              }
            }
          }
        }

        setStatusConfigs(statusRes);
        setWorkers(workersRes);
        
        const prods = await appStore.getProductionOrders();
        setProductionOrders(prods.filter(p => p.orderId === parseInt(id!)));

      } catch (error) {
        console.error('Failed to refresh order detail', error);
      }
    }
  };

  useEffect(() => {
    if (cityQueryInput.length >= 2 && (!selectedCity || cityQueryInput !== selectedCity.Description)) {
      const timer = setTimeout(async () => {
        try {
          const results = await appStore.searchNPCities(cityQueryInput);
          setCityResults(results);
        } catch (e) {
          console.error(e);
        }
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setCityResults([]);
    }
  }, [cityQueryInput, selectedCity]);

  // Server-side search for warehouses
  useEffect(() => {
    if (selectedCity?.Ref && !logisticsForm.isAddressDelivery && isWarehouseDropdownOpen && warehouseSearch.trim().length >= 1) {
      const timer = setTimeout(async () => {
        try {
          const results = await appStore.searchNPWarehouses(selectedCity.Ref, deliveryType, warehouseSearch);
          setWarehouseResults(results);
        } catch (e) {
          console.error(e);
        }
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setWarehouseResults([]);
    }
  }, [selectedCity?.Ref, deliveryType, logisticsForm.isAddressDelivery, warehouseSearch, isWarehouseDropdownOpen]);

  // Auto-resolve warehouse from Woo order
  useEffect(() => {
    if (order && order.npCityRef && !order.npWarehouseRef && order.npWarehouseName) {
      const resolveWarehouse = async () => {
        try {
          // Determine type from name if possible
          let type: 'branch' | 'postomat' | 'all' = 'branch';
          if (order.npWarehouseName.toLowerCase().includes('поштомат')) {
            type = 'postomat';
          }
          
          const results = await appStore.searchNPWarehouses(order.npCityRef, type, order.npWarehouseName);
          if (results && results.length > 0) {
            // Try to find best match
            // If name is just a number "43", match against Number
            const isNumber = /^\d+$/.test(order.npWarehouseName.trim());
            let match = null;
            
            if (isNumber) {
              match = results.find((w: any) => w.Number === order.npWarehouseName.trim());
            }
            
            if (!match) {
               // Try exact description match or first result
               match = results.find((w: any) => w.Description === order.npWarehouseName) || results[0];
            }

            if (match) {
              setLogisticsForm(prev => ({
                ...prev,
                npWarehouseRef: match.Ref,
                npWarehouseName: match.Description
              }));
              setWarehouseSearch(match.Description);
              setInfoMessage('Відділення підтягнуто з НП');
            }
          }
        } catch (e) {
          console.error('Failed to auto-resolve warehouse', e);
        }
      };
      resolveWarehouse();
    }
  }, [order?.id]); // Only run once per order load

  useEffect(() => {
    if (selectedCity?.Ref && !selectedCity.Description) {
      appStore.getNPCityByRef(selectedCity.Ref).then(city => {
        if (city) {
          setSelectedCity({ Ref: city.Ref, Description: city.Description });
          setCityQueryInput(city.Description);
          setLogisticsForm(prev => ({ ...prev, npCityName: city.Description }));
        }
      });
    }
  }, [selectedCity?.Ref, selectedCity?.Description]);

  useEffect(() => {
    if (logisticsForm.npCityRef && logisticsForm.isAddressDelivery && streetSearch.length >= 2 && streetSearch !== logisticsForm.npStreetName) {
      const timer = setTimeout(async () => {
        try {
          const results = await appStore.searchNPStreets(logisticsForm.npCityRef, streetSearch);
          setStreetResults(results);
        } catch (e) {
          console.error(e);
        }
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setStreetResults([]);
    }
  }, [streetSearch, logisticsForm.npCityRef, logisticsForm.isAddressDelivery, logisticsForm.npStreetName]);

  useEffect(() => {
    if (!order) return;
    
    const isDirty = 
      logisticsForm.npCityRef !== (order.npCityRef || '') ||
      logisticsForm.npWarehouseRef !== (order.npWarehouseRef || '') ||
      logisticsForm.isAddressDelivery !== (order.isAddressDelivery || false) ||
      logisticsForm.npStreetRef !== (order.npStreetRef || '') ||
      logisticsForm.npHouse !== (order.npHouse || '') ||
      logisticsForm.npFlat !== (order.npFlat || '');

    // We no longer auto-save. The user must click the Save button.
  }, [logisticsForm, order?.id]);

  if (!order) return <div className="p-10 text-center">Завантаження...</div>;

  const isStatusConfigured = statusConfigs.some(c => c.name === order.status);
  const isFinalStatus = statusConfigs.find(c => c.name === order.status)?.isFinal;

  const handleSaveCustomer = async () => {
    try {
      const res = await fetch(`/api/orders/${order.id}/customer`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer: customerForm })
      });
      const data = await res.json();
      if (data.success) {
        setIsEditingCustomer(false);
        refresh();
      } else {
        setError(data.errors?.join(', '));
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleStatusChange = async (status: OrderStatus) => {
    setError(null);
    if (status === order.status) return;

    if (status === 'Відправлено') {
      setPendingStatus(status);
      setShowConfirm(true);
    } else {
      try {
        const res = await fetch(`/api/orders/${order.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status })
        });
        const data = await res.json();
        if (data.success) {
          refresh();
        } else {
          setError(data.errors?.join(', ') || 'Failed to update status');
        }
      } catch (e: any) {
        setError(e.message);
      }
    }
  };

  const confirmStatusChange = async () => {
    if (pendingStatus) {
      try {
        const res = await fetch(`/api/orders/${order.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: pendingStatus })
        });
        const data = await res.json();
        if (data.success) {
          setShowConfirm(false);
          setPendingStatus(null);
          refresh();
        } else {
          setError(data.errors?.join(', ') || 'Failed to update status');
          setShowConfirm(false);
          setPendingStatus(null);
        }
      } catch (e: any) {
        setError(e.message);
        setShowConfirm(false);
        setPendingStatus(null);
      }
    }
  };

  const handleSaveLogistics = async () => {
    setIsSavingLogistics(true);
    try {
      const delivery = {
        cityRef: logisticsForm.npCityRef,
        cityName: logisticsForm.npCityName,
        warehouseRef: logisticsForm.npWarehouseRef,
        warehouseName: logisticsForm.npWarehouseName,
        isAddressDelivery: logisticsForm.isAddressDelivery,
        streetRef: logisticsForm.npStreetRef,
        streetName: logisticsForm.npStreetName,
        house: logisticsForm.npHouse,
        flat: logisticsForm.npFlat,
        deliveryType
      };

      const res = await fetch(`/api/orders/${order.id}/logistics`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delivery })
      });
      
      const data = await res.json();
      if (data.success) {
        setShowSavedMessage(true);
        setTimeout(() => setShowSavedMessage(false), 2000);
        refresh();
      } else {
        setError(data.errors?.join(', '));
      }
    } catch (err) {
      console.error('Failed to save logistics', err);
    } finally {
      setIsSavingLogistics(false);
    }
  };

  const handleCreateTTN = async () => {
    try {
      const adminToken = localStorage.getItem("admin_token");
      if (!adminToken) {
        alert("Введіть ADMIN_TOKEN у налаштуваннях");
        return;
      }

      setIsNPBusy(true);
      const ttn = await appStore.createNPOrder(order.id, order);
      alert("ТТН створено: " + (ttn || "OK"));
      refresh();
    } catch (err: any) {
      console.error(err);
      alert("Помилка створення ТТН: " + err.message);
    } finally {
      setIsNPBusy(false);
    }
  };

  const handlePrintLabel = async () => {
    if (!order.trackingNumber) return;
    setIsNPBusy(true);
    setError(null);
    try {
      const token = appStore.getAdminToken();
      const headers: Record<string, string> = {};
      if (token) headers['x-admin-token'] = token;

      const response = await fetch(`/api/np/label?ttn=${order.trackingNumber}`, { headers });
      
      if (!response.ok) {
        if (response.status === 401) throw new Error('Unauthorized: Invalid Admin Token');
        
        // Try to parse JSON error if available
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const errData = await response.json();
          throw new Error(errData.error || errData.message || 'Failed to fetch label from server');
        }
        
        throw new Error(`Server returned ${response.status}: Failed to fetch label`);
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/pdf')) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      } else {
        const text = await response.text();
        console.error('Expected PDF but got:', text);
        throw new Error('Server did not return a PDF file');
      }
    } catch (e: any) {
      setError(e.message);
      alert("Помилка друку: " + e.message);
    } finally {
      setIsNPBusy(false);
    }
  };

  const handleSyncStatus = async () => {
    setIsNPBusy(true);
    setError(null);
    setInfoMessage(null);
    try {
      await appStore.syncNPStatus(order.id);
      refresh();
    } catch (e: any) {
      if (e.message.includes('Статус уже оновлювався')) {
        setInfoMessage(e.message);
      } else {
        setError(e.message);
      }
    } finally {
      setIsNPBusy(false);
    }
  };

  const handleAttachManualTTN = async () => {
    if (!manualTTN) return;
    setIsNPBusy(true);
    setError(null);
    try {
      await appStore.attachManualTTN(order.id, manualTTN);
      setShowManualTTNModal(false);
      setManualTTN('');
      refresh();
      alert('ТТН прив’язано. Статус доставки оновлено.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsNPBusy(false);
    }
  };

  const handleClearTTN = () => {
    if (window.confirm('Ви впевнені, що хочете видалити ТТН з цього замовлення?')) {
      try {
        appStore.clearTTN(order.id);
        refresh();
      } catch (e: any) {
        setError(e.message);
      }
    }
  };

  const handleCreateProduction = async () => {
    if (!order) return;
    const result = await appStore.createProductionOrdersFromOrder(order.id);
    if (result.success) {
      refresh();
    } else {
      setError(result.message);
    }
  };

  const handleProductionStatus = async (prodId: string, status: ProductionStatus) => {
    const result = await appStore.setProductionStatus(prodId, status);
    if (result.success) {
      refresh();
    } else {
      setError(result.message);
    }
  };

  const handleAssignWorker = (prodId: string, workerId: string) => {
    appStore.assignProduction(prodId, workerId || null);
    refresh();
  };

  const handleReleaseReservation = (resId: string) => {
    if (window.confirm('Ви впевнені, що хочете зняти цей резерв?')) {
      appStore.removeReservation(resId);
      refresh();
    }
  };

  const handleLinkPayment = async (transactionId: string) => {
    const result = await appStore.linkTransactionToOrder(transactionId, order.id);
    if (result.success) {
      setShowLinkModal(false);
      refresh();
    } else {
      alert(result.message);
    }
  };

  const handleUnlinkPayment = async (e: MouseEvent, transactionId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (window.confirm('Ви впевнені, що хочете відв’язати цей платіж?')) {
      const result = await appStore.unlinkTransactionFromOrder(transactionId);
      if (result.success) {
        refresh();
      } else {
        alert(result.message);
      }
    }
  };

  const handleUpdateItemPrice = async (index: number, newPrice: number) => {
    try {
      const res = await appStore.updateOrderItemPrice(order.id, index, newPrice);
      if (res.success) {
        refresh();
      } else {
        alert(res.error || 'Помилка оновлення ціни');
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleDeleteItem = async (index: number) => {
    if (window.confirm('Ви впевнені, що хочете видалити цей товар із замовлення?')) {
      try {
        const res = await appStore.deleteOrderItem(order.id, index);
        if (res.success) {
          refresh();
        } else {
          alert(res.error || 'Помилка видалення товару');
        }
      } catch (e: any) {
        alert(e.message);
      }
    }
  };

  const handleAddItem = async (product: any, variation?: any) => {
    const newItem = {
      productId: product.id,
      sku: variation ? variation.sku : product.sku,
      barcode: variation ? variation.barcode : product.barcode,
      name: product.name + (variation ? ` (${variation.attributes.map((a: any) => a.option).join(', ')})` : ''),
      qty: 1,
      unitPrice: variation ? parseFloat(variation.price) : parseFloat(product.price),
      photoUrl: product.images?.[0]?.src || product.photoUrl || '',
      variationId: variation ? variation.id : undefined
    };

    try {
      const res = await appStore.addOrderItem(order.id, newItem);
      if (res.success) {
        setShowAddItemModal(false);
        refresh();
      } else {
        alert(res.error || 'Помилка додавання товару');
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const getOrderTotal = () => {
    return order.items.reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
  };

  const paidAmount = appStore.getOrderPaidAmount(order.id);
  const totalAmount = getOrderTotal();
  
  const getPaymentStatus = () => {
    if (paidAmount === 0) return { label: 'Не оплачено', color: 'bg-red-100 text-red-600' };
    if (paidAmount < totalAmount) return { label: 'Частково оплачено', color: 'bg-amber-100 text-amber-600' };
    return { label: 'Оплачено', color: 'bg-emerald-100 text-emerald-600' };
  };

  const paymentStatus = getPaymentStatus();

  const canShip = appStore.canShip(order.id);
  const needsProduction = !canShip && order.status !== 'Скасовано' && order.status !== 'Завершено';

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 px-6 py-4 rounded-2xl flex items-center gap-3 shadow-sm animate-in fade-in slide-in-from-top-4">
          <AlertCircle size={20} />
          <p className="font-medium">{error}</p>
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-600">✕</button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to={location.state?.from || '/'} className="p-2 rounded-full hover:bg-black/5 transition-colors">
            <ChevronLeft size={24} />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight">Замовлення #{order.number || order.id}</h1>
              <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${statusColors[order.status] || 'bg-gray-100 text-gray-600'}`}>
                {order.status}
              </div>
              {!isStatusConfigured && (
                <span className="flex items-center gap-1 text-[9px] text-amber-600 font-bold uppercase px-1 bg-amber-50 rounded-md">
                  <AlertTriangle size={10} />
                  Статус не налаштований
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 mt-2 text-sm text-black/60">
              <span>Створено: {new Date(order.createdAt).toLocaleString('uk-UA')}</span>
              <div className="w-1 h-1 rounded-full bg-black/20" />
              <div className="flex items-center gap-2">
                <span>Відправка:</span>
                <input 
                  type="date" 
                  className="bg-transparent border-b border-black/10 hover:border-black/30 focus:border-black outline-none px-0 py-0 text-sm font-medium transition-colors w-[130px]"
                  value={order.shipmentDate ? new Date(order.shipmentDate).toISOString().split('T')[0] : ''}
                  onChange={(e) => {
                    const date = e.target.value ? new Date(e.target.value).toISOString() : null;
                    if (date) appStore.updateOrderShipmentDate(order.id, date);
                  }}
                />
              </div>
            </div>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-black/40 uppercase font-bold tracking-wider">Сума (без доставки)</p>
          <p className="text-3xl font-bold">{totalAmount} грн</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* LEFT COLUMN (WIDE) */}
        <div className="lg:col-span-2 space-y-8">
          {/* 1) Покупець */}
          <AppleCard className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <User size={20} className="text-black/40" />
                <h2 className="text-lg font-semibold">Покупець</h2>
              </div>
              <div className="flex items-center gap-2">
                {isEditingCustomer ? (
                  <div className="flex gap-2">
                    <button onClick={() => setIsEditingCustomer(false)} className="text-[10px] font-bold text-black/40 uppercase hover:underline">Скасувати</button>
                    <button onClick={handleSaveCustomer} className="text-[10px] font-bold text-[#0071E3] uppercase hover:underline">Зберегти</button>
                  </div>
                ) : (
                  <button onClick={() => setIsEditingCustomer(true)} className="text-[10px] font-bold text-[#0071E3] uppercase hover:underline">Редагувати</button>
                )}
                {order.customerId && (
                  <button 
                    onClick={() => navigate(`/customers/${order.customerId}`, { state: { from: location.pathname + location.search, rootFrom: location.pathname + location.search } })}
                    className="text-xs font-bold text-[#0071E3] uppercase hover:underline flex items-center gap-1 ml-2"
                  >
                    Картка клієнта
                    <ChevronRight size={14} />
                  </button>
                )}
              </div>
            </div>
            
            {isEditingCustomer ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Ім'я</label>
                    <input 
                      type="text" 
                      value={customerForm.name} 
                      onChange={e => setCustomerForm({...customerForm, name: e.target.value})}
                      className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Телефон</label>
                    <input 
                      type="text" 
                      value={customerForm.phone} 
                      onChange={e => setCustomerForm({...customerForm, phone: e.target.value})}
                      className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Email</label>
                    <input 
                      type="email" 
                      value={customerForm.email} 
                      onChange={e => setCustomerForm({...customerForm, email: e.target.value})}
                      className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Місто</label>
                    <input 
                      type="text" 
                      value={customerForm.city} 
                      onChange={e => setCustomerForm({...customerForm, city: e.target.value})}
                      className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-black/40 uppercase font-bold tracking-wider mb-1">Ім'я</p>
                  <p className="font-medium">{order.customer.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-black/40 uppercase font-bold tracking-wider mb-1">Телефон</p>
                  <div className="flex items-center gap-2 justify-end">
                    <p className="font-medium">
                      {(() => {
                        const cleaned = order.customer.phone.replace(/\s/g, '');
                        if (cleaned.length === 13 && cleaned.startsWith('+380')) {
                          return `${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6, 9)} ${cleaned.slice(9, 11)} ${cleaned.slice(11, 13)}`;
                        }
                        return order.customer.phone;
                      })()}
                    </p>
                    <button 
                      onClick={() => {
                        const cleaned = order.customer.phone.replace(/\s/g, '');
                        navigator.clipboard.writeText(cleaned);
                        setCopyToast(true);
                        setTimeout(() => setCopyToast(false), 2000);
                      }}
                      className="p-1.5 hover:bg-black/5 rounded-lg transition-colors text-black/40 hover:text-black"
                      title="Копіювати телефон"
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </AppleCard>

          {/* 2) Товари у замовленні */}
          <AppleCard className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Package size={20} className="text-black/40" />
                <h2 className="text-lg font-semibold">Товари у замовленні</h2>
              </div>
              <AppleButton 
                variant="secondary" 
                className="flex items-center gap-2 py-1.5 px-3 text-xs"
                onClick={() => setShowAddItemModal(true)}
              >
                <Plus size={14} />
                <span>Додати товар</span>
              </AppleButton>
            </div>
            
            {!appStore.canShip(order.id) && order.status !== 'Відправлено' && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-100 flex items-center gap-2">
                <AlertTriangle size={14} className="text-red-500" />
                <span className="text-[10px] text-red-600 font-bold uppercase">Недостатньо товару на складі для відправлення</span>
              </div>
            )}
            
            <DataTableShell headers={['Фото', 'Товар', 'SKU', 'Кількість', 'Фізично', 'В резерві', 'Доступно', 'Ціна за од.', 'Сума', 'Дії']}>
              {order.items.map((item, idx) => {
                const product = (products ?? []).find(p => p.id === item.productId);
                const reserved = product ? appStore.getActiveReservedQty(product.id) : 0;
                const available = product ? appStore.getAvailableQty(product.id) : 0;
                const imageUrl = product?.images?.[0]?.src || product?.photoUrl;
                
                const variantSku = item.variantSku || (() => {
                    if (item.variationId && product?.variationsData) {
                        const v = product.variationsData.find((v:any) => v.id.toString() === item.variationId);
                        return v ? v.sku : '';
                    }
                    return '';
                })();
                const productSku = item.productSku || product?.sku || '';
                const displaySku = variantSku || productSku || item.sku;
                
                // Remove duplicate size suffix (e.g. "Name 38" -> "Name") if it looks like a size
                const cleanName = item.name.replace(/\s+\d{2}$/, '').trim();

                return (
                  <tr key={idx}>
                    <td className="w-[60px]">
                      <div className="w-[50px] h-[50px] rounded-lg bg-black/5 flex items-center justify-center overflow-hidden shrink-0 border border-black/5">
                        {imageUrl ? (
                          <img src={imageUrl} alt={item.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <Package size={20} className="text-black/20" />
                        )}
                      </div>
                    </td>
                    <td>
                      <div>
                        <span className="font-medium block">{cleanName}</span>
                        {item.meta && item.meta.length > 0 && (
                           <div className="text-[10px] text-black/40 flex flex-wrap gap-1 mt-1">
                             {item.meta.filter((m:any) => !m.key.startsWith('_')).map((m:any, i:number) => (
                               <span key={i} className="bg-black/5 px-1.5 py-0.5 rounded text-[9px] font-medium uppercase tracking-wider">{m.value}</span>
                             ))}
                           </div>
                         )}
                      </div>
                    </td>
                    <td className="text-black/40 text-xs">
                      <div className="flex flex-col">
                        <span className="font-bold text-black/60">{displaySku}</span>
                        {variantSku && productSku && variantSku !== productSku && (
                            <span className="text-[9px] text-black/30">Model: {productSku}</span>
                        )}
                      </div>
                    </td>
                    <td className="font-bold">{item.qty}</td>
                    <td className="text-xs text-black/60">{product?.inStockQty || 0}</td>
                    <td className="text-xs text-blue-500">{reserved}</td>
                    <td className={`text-xs font-bold ${available < 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                      {available}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <input 
                          type="number" 
                          className="w-20 bg-black/5 border-none rounded-lg px-2 py-1 text-sm outline-none font-medium"
                          value={item.unitPrice}
                          onChange={(e) => handleUpdateItemPrice(idx, parseFloat(e.target.value) || 0)}
                        />
                        <span className="text-xs text-black/40">грн</span>
                      </div>
                    </td>
                    <td className="font-semibold">{item.qty * item.unitPrice} грн</td>
                    <td>
                      <button 
                        onClick={() => handleDeleteItem(idx)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 transition-colors"
                        title="Видалити товар"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </DataTableShell>
          </AppleCard>

          {/* 3) Резерви */}
          <AppleCard className="p-6">
            <div className="flex items-center gap-2 mb-6">
              <Box size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">Резерви</h2>
            </div>
            <DataTableShell headers={['SKU', 'Кількість', 'Статус', 'Дата', 'Дії']}>
              {reservations.map((res) => (
                <tr key={res.id}>
                  <td className="text-xs font-medium">{res.sku}</td>
                  <td className="font-medium">{res.qtyReserved}</td>
                  <td>
                    <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                      res.status === 'active' ? 'bg-blue-100 text-blue-600' :
                      res.status === 'active_partial' ? 'bg-amber-100 text-amber-600' :
                      res.status === 'consumed' ? 'bg-gray-100 text-gray-400' :
                      'bg-red-100 text-red-300'
                    }`}>
                      {res.status === 'active' ? 'Активний' : 
                       res.status === 'active_partial' ? 'Частковий' :
                       res.status === 'consumed' ? 'Списано' : 'Знято'}
                    </span>
                  </td>
                  <td className="text-[10px] text-black/40">
                    {new Date(res.createdAt).toLocaleDateString('uk-UA')}
                  </td>
                  <td>
                    {(res.status === 'active' || res.status === 'active_partial') && (
                      <button 
                        onClick={() => handleReleaseReservation(res.id)}
                        className="p-1.5 rounded-full hover:bg-red-50 text-red-400 transition-colors"
                        title="Зняти резерв"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {reservations.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-4 text-black/20 text-sm">Резервів немає</td>
                </tr>
              )}
            </DataTableShell>
          </AppleCard>
        </div>

        {/* RIGHT COLUMN (NARROW) */}
        <div className="lg:col-span-1 space-y-8">
          {/* 1) Статус */}
          <AppleCard className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={20} className="text-black/40" />
                <h2 className="text-lg font-semibold">Статус</h2>
              </div>
              <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${statusColors[order.status]}`}>
                {order.status}
              </span>
            </div>
            
            <div className="space-y-4">
              <select 
                className="w-full h-12 bg-black/5 border-none rounded-xl px-4 text-sm font-medium outline-none focus:ring-2 focus:ring-black/5 transition-all cursor-pointer"
                value={order.status}
                onChange={(e) => handleStatusChange(e.target.value as OrderStatus)}
              >
                {statuses.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </AppleCard>

          {/* 2) Оплата */}
          <AppleCard className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <CreditCard size={20} className="text-black/40" />
                <h2 className="text-lg font-semibold">Оплата</h2>
              </div>
              <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${paymentStatus.color}`}>
                {paymentStatus.label}
              </span>
            </div>

            <div className="space-y-4 mb-6">
              <div className="flex justify-between text-sm">
                <span className="text-black/40">Спосіб оплати:</span>
                <span className="font-medium">{order.paymentMethodTitle || order.paymentMethod || '—'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-black/40">Сума (без доставки):</span>
                <span className="font-semibold">{totalAmount} грн</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-black/40">Сплачено:</span>
                <span className="font-bold text-emerald-600">{paidAmount} грн</span>
              </div>
              <div className="h-px bg-black/5" />
              <div className="flex justify-between text-sm">
                <span className="text-black/40">Залишок:</span>
                <span className="font-bold text-red-500">{Math.max(0, totalAmount - paidAmount)} грн</span>
              </div>
            </div>

            {order.paymentMethod === 'cod' && !appStore.getStatusConfigs().find(c => c.name === order.status)?.isFinal && (
              <div className="mb-6 p-3 rounded-xl bg-blue-50 border border-blue-100 flex items-start gap-2 animate-in fade-in slide-in-from-top-2">
                <AlertCircle size={14} className="text-blue-500 mt-0.5 shrink-0" />
                <p className="text-[10px] text-blue-700 leading-tight">
                  <span className="font-bold uppercase block mb-0.5">Накладений платіж</span>
                  Очікується після отримання замовлення клієнтом.
                </p>
              </div>
            )}

            <div className="space-y-3">
              {payments.map(p => (
                <div key={p.id} className="relative group">
                  <Link 
                    to="/payments" 
                    className="block p-3 rounded-xl bg-black/5 hover:bg-black/10 transition-colors"
                  >
                    <div className="flex justify-between items-start mb-1">
                      <AmountDisplay amount={p.amount} className="text-xs" />
                      <span className="text-[10px] text-black/40">{new Date(p.occurredAt).toLocaleDateString('uk-UA')}</span>
                    </div>
                    <p className="text-[10px] text-black/60 truncate pr-6">{p.description || 'Без опису'}</p>
                  </Link>
                  <button 
                    onClick={(e) => handleUnlinkPayment(e, p.id)}
                    className="absolute right-2 bottom-2 p-1.5 rounded-lg bg-white/80 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-50"
                    title="Відв’язати"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              
              <AppleButton 
                variant="secondary" 
                className="w-full flex items-center justify-center gap-2 py-2"
                onClick={() => setShowLinkModal(true)}
              >
                <Plus size={16} />
                <span>Прив’язати платіж</span>
              </AppleButton>
            </div>
          </AppleCard>

          {/* Plata by Mono */}
          <AppleCard className="p-6">
            <div className="flex items-center gap-2 mb-6">
              <CreditCard size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">Plata by Mono</h2>
            </div>
            
            <div className="space-y-4">
              {order.monoInvoiceUrl ? (
                <div className="p-4 rounded-xl bg-black/5 flex flex-col gap-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-black/40">Інвойс створено</span>
                    <span className="font-mono text-xs">{order.monoInvoiceId}</span>
                  </div>
                  <a 
                    href={order.monoInvoiceUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-2 bg-black text-white rounded-xl text-sm font-medium hover:bg-black/80 transition-colors"
                  >
                    <span>Відкрити сторінку оплати</span>
                    <LinkIcon size={14} />
                  </a>
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(order.monoInvoiceUrl!);
                      setCopyToast(true);
                      setTimeout(() => setCopyToast(false), 2000);
                    }}
                    className="flex items-center justify-center gap-2 w-full py-2 bg-black/5 text-black rounded-xl text-sm font-medium hover:bg-black/10 transition-colors"
                  >
                    <Copy size={14} />
                    <span>Копіювати посилання</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider">Додаткова сума (грн)</label>
                    <input 
                      type="number" 
                      id="monoAdditionalAmount"
                      placeholder="0"
                      className="w-full bg-black/5 border-none rounded-xl px-4 py-2 text-sm outline-none" 
                    />
                    <p className="text-[10px] text-black/40 mt-1">
                      Буде додано до суми замовлення ({totalAmount} грн)
                    </p>
                  </div>
                  <AppleButton 
                    className="w-full flex items-center justify-center gap-2 py-2"
                    onClick={async () => {
                      const input = document.getElementById('monoAdditionalAmount') as HTMLInputElement;
                      const additionalAmount = parseFloat(input.value || '0');
                      try {
                        const res = await appStore.createMonoInvoice(order.id, additionalAmount);
                        if (res.success) {
                          setOrder({ ...order, monoInvoiceId: res.invoiceId, monoInvoiceUrl: res.invoiceUrl });
                        } else {
                          alert('Помилка створення інвойсу: ' + (res.error || 'Невідома помилка'));
                        }
                      } catch (e: any) {
                        alert('Помилка: ' + e.message);
                      }
                    }}
                  >
                    <span>Створити інвойс</span>
                  </AppleButton>
                </div>
              )}
            </div>
          </AppleCard>

          {/* Linked Documents */}
          <AppleCard className="p-6">
            <div className="flex items-center gap-2 mb-6">
              <LinkIcon size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">Пов’язані документи</h2>
            </div>
            
            <div className="space-y-3">
              {linkedDocuments.length > 0 ? (
                linkedDocuments.map(doc => (
                  <div key={doc.id} className="p-3 rounded-xl bg-black/5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        doc.type === 'payment' ? 'bg-emerald-100 text-emerald-600' :
                        doc.type === 'ttn' ? 'bg-blue-100 text-blue-600' :
                        doc.type === 'sale' ? 'bg-purple-100 text-purple-600' :
                        doc.type === 'return' ? 'bg-red-100 text-red-600' :
                        'bg-black/10 text-black/40'
                      }`}>
                        {doc.type === 'payment' ? <CreditCard size={14} /> :
                         doc.type === 'ttn' ? <Truck size={14} /> :
                         doc.type === 'sale' ? <FileText size={14} /> :
                         doc.type === 'return' ? <RotateCcw size={14} /> :
                         <FileText size={14} />}
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider">{doc.type === 'payment' ? 'Платіж' : doc.type === 'ttn' ? 'ТТН' : doc.type === 'sale' ? 'Продаж' : doc.type === 'return' ? 'Повернення' : doc.type}</p>
                        <p className="text-[10px] text-black/40">{doc.number} • {new Date(doc.date).toLocaleDateString('uk-UA')}</p>
                      </div>
                    </div>
                    {doc.amount && <AmountDisplay amount={doc.amount} className="text-xs font-bold" />}
                    {!doc.amount && doc.status && <span className="text-[10px] font-bold text-black/40 uppercase">{doc.status}</span>}
                  </div>
                ))
              ) : (
                <p className="text-center py-4 text-black/20 text-xs italic">Пов’язаних документів не знайдено</p>
              )}
            </div>
          </AppleCard>

          {/* 3) Доставка */}
          <AppleCard className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Truck size={20} className="text-black/40" />
                <h2 className="text-lg font-semibold">Доставка</h2>
              </div>
              <div className="flex items-center gap-2">
                {isSavingLogistics && <span className="text-[10px] text-blue-500 font-bold animate-pulse uppercase tracking-wider">Збереження...</span>}
                {showSavedMessage && <span className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider">Збережено</span>}
                <AppleButton 
                  variant="secondary" 
                  className="py-1 px-3 text-xs"
                  onClick={handleSaveLogistics}
                  disabled={isSavingLogistics}
                >
                  Зберегти
                </AppleButton>
              </div>
            </div>

            <div className="space-y-4">
              {infoMessage && (
                <div className="p-2 rounded-lg bg-blue-50 border border-blue-100 flex items-center gap-2 mb-4">
                  <AlertCircle size={12} className="text-blue-500" />
                  <span className="text-[9px] text-blue-600 font-bold uppercase">{infoMessage}</span>
                </div>
              )}
              {order.deliveryStatus && (
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={12} className="text-emerald-500" />
                    <span className="text-[9px] text-emerald-600 font-bold uppercase">{order.deliveryStatus}</span>
                  </div>
                  {order.deliveryStatusLastChecked && (
                    <span className="text-[8px] text-black/20">
                      {new Date(order.deliveryStatusLastChecked).toLocaleTimeString('uk-UA')}
                    </span>
                  )}
                </div>
              )}
              
              <div className={`p-2 rounded-lg flex items-center justify-between border ${order.trackingNumber ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100'}`}>
                <div className="flex items-center gap-2">
                  {order.trackingNumber ? <CheckCircle2 size={12} className="text-emerald-500" /> : <AlertTriangle size={12} className="text-amber-500" />}
                  <span className={`text-[9px] font-bold uppercase ${order.trackingNumber ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {order.trackingNumber ? `ТТН: ${order.trackingNumber}` : 'ТТН не створено'}
                  </span>
                </div>
                {order.trackingNumber && (
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(order.trackingNumber!);
                      setCopyToast(true);
                      setTimeout(() => setCopyToast(false), 2000);
                    }}
                    className="p-1 hover:bg-black/10 rounded transition-colors"
                    title="Копіювати ТТН"
                  >
                    <Copy size={12} className="text-black/40" />
                  </button>
                )}
              </div>

              {/* Inline Editing Controls */}
              <div className="space-y-4 pt-2 border-t border-black/5">
                <div>
                  <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Місто</label>
                  <div className="relative">
                    <input 
                      type="text" 
                      className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-black/5"
                      value={cityQueryInput}
                      onChange={(e) => {
                        setCityQueryInput(e.target.value);
                        if (selectedCity && e.target.value !== selectedCity.Description) {
                          setSelectedCity(null);
                        }
                      }}
                      placeholder="Пошук міста..."
                    />
                    {cityResults.length > 0 && cityQueryInput !== selectedCity?.Description && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-black/5 rounded-xl shadow-xl z-50 max-h-40 overflow-y-auto custom-scrollbar">
                        {cityResults.map(c => (
                          <button
                            key={c.Ref}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-black/5 transition-colors"
                            onClick={() => {
                              setSelectedCity({ Ref: c.Ref, Description: c.Description });
                              setLogisticsForm({ 
                                ...logisticsForm, 
                                npCityRef: c.Ref, 
                                npCityName: c.Description, 
                                npWarehouseRef: '', 
                                npWarehouseName: '', 
                                npStreetRef: '', 
                                npStreetName: '' 
                              });
                              setCityQueryInput(c.Description);
                              setWarehouseSearch('');
                              setStreetSearch('');
                              setCityResults([]);
                            }}
                          >
                            {c.Description}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 py-1">
                  <input 
                    type="checkbox" 
                    id="isAddressDelivery"
                    className="rounded border-black/10 text-black focus:ring-black"
                    checked={logisticsForm.isAddressDelivery}
                    onChange={(e) => setLogisticsForm({ ...logisticsForm, isAddressDelivery: e.target.checked })}
                  />
                  <label htmlFor="isAddressDelivery" className="text-xs font-medium cursor-pointer">Адресна доставка</label>
                </div>

                {!logisticsForm.isAddressDelivery ? (
                  <>
                    <div>
                      <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Тип доставки</label>
                      <div className="flex gap-2">
                        <button 
                          className={`flex-1 py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${deliveryType === 'branch' ? 'bg-black text-white' : 'bg-black/5 text-black/40 hover:bg-black/10'}`}
                          onClick={() => setDeliveryType('branch')}
                        >
                          Відділення
                        </button>
                        <button 
                          className={`flex-1 py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${deliveryType === 'postomat' ? 'bg-black text-white' : 'bg-black/5 text-black/40 hover:bg-black/10'}`}
                          onClick={() => setDeliveryType('postomat')}
                        >
                          Поштомат
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Відділення / Поштомат</label>
                      <div className="relative">
                        <input 
                          type="text" 
                          className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-black/5"
                          value={warehouseSearch}
                          onChange={(e) => {
                            setWarehouseSearch(e.target.value);
                            setIsWarehouseDropdownOpen(true);
                          }}
                          onFocus={() => setIsWarehouseDropdownOpen(true)}
                          onBlur={() => setTimeout(() => setIsWarehouseDropdownOpen(false), 200)}
                          placeholder="Номер або адреса..."
                          disabled={!selectedCity?.Ref}
                        />
                        {isWarehouseDropdownOpen && warehouseResults.length > 0 && (
                          <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-black/5 rounded-xl shadow-xl z-50 max-h-40 overflow-y-auto custom-scrollbar">
                            {warehouseResults.map(w => (
                              <button
                                key={w.Ref}
                                className="w-full text-left px-3 py-2 text-xs hover:bg-black/5 transition-colors"
                                onClick={() => {
                                  setLogisticsForm({ ...logisticsForm, npWarehouseRef: w.Ref, npWarehouseName: w.Description });
                                  setWarehouseSearch(w.Description);
                                  setIsWarehouseDropdownOpen(false);
                                }}
                              >
                                {w.Description}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Вулиця</label>
                      <div className="relative">
                        <input 
                          type="text" 
                          className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-black/5"
                          value={streetSearch}
                          onChange={(e) => setStreetSearch(e.target.value)}
                          placeholder="Пошук вулиці..."
                          disabled={!selectedCity?.Ref}
                        />
                        {streetResults.length > 0 && streetSearch !== logisticsForm.npStreetName && (
                          <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-black/5 rounded-xl shadow-xl z-50 max-h-40 overflow-y-auto custom-scrollbar">
                            {streetResults.map(s => (
                              <button
                                key={s.Ref}
                                className="w-full text-left px-3 py-2 text-xs hover:bg-black/5 transition-colors"
                                onClick={() => {
                                  setLogisticsForm({ ...logisticsForm, npStreetRef: s.Ref, npStreetName: s.Description });
                                  setStreetSearch(s.Description);
                                  setStreetResults([]);
                                }}
                              >
                                {s.Description}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Будинок</label>
                        <input 
                          type="text" 
                          className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-black/5"
                          value={logisticsForm.npHouse}
                          onChange={(e) => setLogisticsForm({ ...logisticsForm, npHouse: e.target.value })}
                          placeholder="№"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1 block">Квартира</label>
                        <input 
                          type="text" 
                          className="w-full bg-black/5 border-none rounded-xl py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-black/5"
                          value={logisticsForm.npFlat}
                          onChange={(e) => setLogisticsForm({ ...logisticsForm, npFlat: e.target.value })}
                          placeholder="№"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 space-y-4 border-t border-black/5">
                <div className="space-y-2">
                  {!order.trackingNumber && order.npCityRef && (order.npWarehouseRef || order.isAddressDelivery) && (
                    <div className="space-y-2">
                      {(!npConfig.senderRef || !npConfig.contactSenderRef || !npConfig.citySenderRef || !npConfig.warehouseSenderRef) && (
                        <div className="p-2 rounded-lg bg-red-50 border border-red-100 flex items-center gap-2">
                          <AlertTriangle size={12} className="text-red-500" />
                          <span className="text-[9px] text-red-600 font-bold uppercase">Налаштуйте відправника в Settings</span>
                        </div>
                      )}
                      <AppleButton 
                        className="w-full py-2 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700"
                        onClick={handleCreateTTN}
                        disabled={isNPBusy || !isServerReady || !npConfig.senderRef || !npConfig.contactSenderRef || !npConfig.citySenderRef || !npConfig.warehouseSenderRef}
                      >
                        <RefreshCw size={14} className={isNPBusy ? 'animate-spin' : ''} />
                        <span>Створити ТТН</span>
                      </AppleButton>
                    </div>
                  )}
                  {!order.trackingNumber && !isFinalStatus && (
                    <AppleButton 
                      variant="secondary" 
                      className="w-full py-2 flex items-center justify-center gap-2"
                      onClick={() => setShowManualTTNModal(true)}
                    >
                      <LinkIcon size={14} />
                      <span>Прив’язати ТТН</span>
                    </AppleButton>
                  )}
                  {order.trackingNumber && (
                    <>
                      <AppleButton 
                        variant="secondary" 
                        className="w-full py-2 flex items-center justify-center gap-2"
                        onClick={handlePrintLabel}
                        disabled={!isServerReady}
                      >
                        <Printer size={14} />
                        <span>Друк</span>
                      </AppleButton>
                      <AppleButton 
                        variant="secondary" 
                        className="w-full py-2 flex items-center justify-center gap-2"
                        onClick={handleSyncStatus}
                        disabled={isNPBusy || !isServerReady}
                      >
                        <RefreshCw size={14} className={isNPBusy ? 'animate-spin' : ''} />
                        <span>Оновити</span>
                      </AppleButton>
                      {!isFinalStatus && (
                        <AppleButton 
                          variant="secondary" 
                          className="w-full py-2 flex items-center justify-center gap-2 text-red-500 hover:bg-red-50"
                          onClick={handleClearTTN}
                        >
                          <Trash2 size={14} />
                          <span>Очистити ТТН</span>
                        </AppleButton>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </AppleCard>

          {/* 4) Виробництво */}
          <AppleCard className="p-6">
            <div className="flex items-center gap-2 mb-6">
              <RefreshCw size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">Виробництво</h2>
            </div>
            
            {productionOrders.length === 0 ? (
              <div className="space-y-4">
                {needsProduction && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-100 flex items-start gap-3">
                    <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-amber-700 uppercase tracking-wider mb-1">Рекомендовано створити виробниче</p>
                      <p className="text-xs text-amber-600">Не вистачає товару на складі для відправлення.</p>
                    </div>
                  </div>
                )}
                <AppleButton 
                  onClick={handleCreateProduction} 
                  className="w-full py-2 flex items-center justify-center gap-2"
                >
                  Створити замовлення
                </AppleButton>
              </div>
            ) : (
              <div className="space-y-6">
                {productionOrders.map(po => (
                  <div key={po.id} className="p-4 rounded-2xl bg-black/5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Замовлення: {po.id}</p>
                        <span className="px-2 py-1 rounded-md bg-black/10 text-xs font-bold uppercase tracking-wider">
                          {po.status}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-black/40 uppercase font-bold tracking-wider mb-1">Майстер</p>
                        <select 
                          className="bg-black/10 border-none rounded-lg px-2 py-1 text-xs outline-none font-medium"
                          value={po.assigneeId || ''}
                          onChange={(e) => handleAssignWorker(po.id, e.target.value)}
                          disabled={po.status === 'Вироблено' || po.status === 'Скасовано'}
                        >
                          <option value="">Не призначено</option>
                          {workers.map(w => (
                            <option key={w.id} value={w.id}>{w.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">
                          {products.find(p => p.id === po.productId)?.name || po.productId}
                        </p>
                        <p className="text-xs text-black/40 font-mono mt-0.5">
                          К-сть: {po.qty}
                        </p>
                      </div>
                    </div>

                    {po.status !== 'Вироблено' && po.status !== 'Скасовано' && (
                      <div className="pt-4 border-t border-black/10 flex flex-wrap gap-2">
                        {po.status === 'Нове' && (
                          <AppleButton onClick={() => handleProductionStatus(po.id, 'В роботі')} className="flex-1 text-xs py-2">
                            В роботу
                          </AppleButton>
                        )}
                        {po.status === 'В роботі' && (
                          <AppleButton onClick={() => handleProductionStatus(po.id, 'Вироблено')} className="flex-1 text-xs py-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                            Вироблено
                          </AppleButton>
                        )}
                        <AppleButton variant="secondary" onClick={() => handleProductionStatus(po.id, 'Скасовано')} className="text-xs py-2 text-red-500">
                          Скасувати
                        </AppleButton>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </AppleCard>

          {/* 5) Історія статусів */}
          <AppleCard className="p-6">
            <div className="flex items-center gap-2 mb-6">
              <RefreshCw size={20} className="text-black/40" />
              <h2 className="text-lg font-semibold">Історія статусів</h2>
            </div>
            <div className="space-y-4">
              {order.statusHistory && order.statusHistory.length > 0 ? (
                order.statusHistory.slice().reverse().map((h, idx) => (
                  <div key={idx} className="flex gap-3 relative">
                    {idx !== order.statusHistory.length - 1 && (
                      <div className="absolute left-[7px] top-4 bottom-[-16px] w-px bg-black/5" />
                    )}
                    <div className="w-4 h-4 rounded-full bg-black/5 border-2 border-white shrink-0 mt-1 z-10" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${statusColors[h.status]}`}>
                          {h.status}
                        </span>
                        <span className="text-[10px] text-black/40">
                          {new Date(h.timestamp).toLocaleString('uk-UA')}
                        </span>
                      </div>
                      {h.actor && <p className="text-[10px] text-black/60 mt-0.5">Виконав: {h.actor}</p>}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-center py-4 text-black/20 text-sm">Історія відсутня</p>
              )}
            </div>
          </AppleCard>
        </div>
      </div>

      {/* Shipping Confirmation Modal */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <AppleCard className="max-w-md w-full p-8 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-purple-100 flex items-center justify-center text-purple-600">
                <Truck size={32} />
              </div>
              <h3 className="text-xl font-bold">Підтвердіть відправку</h3>
              <p className="text-black/60">
                Зміна статусу на <strong>"Відправлено"</strong> спише товар з фізичного складу та завершить резервування.
              </p>
              <div className="flex gap-3 w-full pt-4">
                <AppleButton 
                  variant="secondary" 
                  className="flex-1"
                  onClick={() => setShowConfirm(false)}
                >
                  Скасувати
                </AppleButton>
                <AppleButton 
                  className="flex-1 bg-purple-600 hover:bg-purple-700"
                  onClick={confirmStatusChange}
                >
                  Підтвердити
                </AppleButton>
              </div>
            </div>
          </AppleCard>
        </div>
      )}

      {/* Link Payment Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <AppleCard className="max-w-2xl w-full p-0 shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-6 border-b border-black/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LinkIcon size={20} className="text-black/40" />
                <h3 className="text-xl font-bold">
                  Прив’язати платіж — <span className="text-black/40">{order.customer?.name || '—'}</span>
                </h3>
              </div>
              <button onClick={() => setShowLinkModal(false)} className="text-black/40 hover:text-black">✕</button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
              <DataTableShell headers={['Дата', 'Платник', 'Опис', 'Сума', 'Дія']}>
                {unlinkedPayments.map(p => (
                  <tr key={p.id}>
                    <td className="text-[10px] text-black/40">
                      {new Date(p.occurredAt).toLocaleString('uk-UA')}
                    </td>
                    <td className="font-medium text-xs">{p.payerName || 'Невідомо'}</td>
                    <td className="text-[10px] text-black/60 truncate max-w-[150px]">{p.description}</td>
                    <td>
                      <AmountDisplay amount={p.amount} className="text-xs" />
                    </td>
                    <td>
                      <AppleButton 
                        variant="secondary" 
                        className="py-1 px-3 text-[10px]"
                        onClick={() => handleLinkPayment(p.id)}
                      >
                        Обрати
                      </AppleButton>
                    </td>
                  </tr>
                ))}
                {unlinkedPayments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-black/20">Немає вільних платежів</td>
                  </tr>
                )}
              </DataTableShell>
            </div>
            
            <div className="p-4 bg-black/5 border-t border-black/5 flex justify-end">
              <AppleButton variant="secondary" onClick={() => setShowLinkModal(false)}>Закрити</AppleButton>
            </div>
          </AppleCard>
        </div>
      )}

      {/* Manual TTN Modal */}
      {showManualTTNModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <AppleCard className="max-w-md w-full p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold">Прив’язати ТТН</h3>
              <button onClick={() => setShowManualTTNModal(false)} className="text-black/40 hover:text-black">✕</button>
            </div>
            
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs text-black/40 uppercase font-bold tracking-wider">Номер ТТН</label>
                <input 
                  type="text" 
                  value={manualTTN}
                  onChange={(e) => setManualTTN(e.target.value)}
                  placeholder="Введіть 11 або 14 цифр..."
                  className="w-full bg-black/5 border-none rounded-xl px-4 py-3 text-sm outline-none font-mono"
                  autoFocus
                />
              </div>
              
              <div className="flex gap-3 pt-4">
                <AppleButton 
                  variant="secondary" 
                  className="flex-1"
                  onClick={() => setShowManualTTNModal(false)}
                >
                  Скасувати
                </AppleButton>
                <AppleButton 
                  className="flex-1"
                  onClick={handleAttachManualTTN}
                  disabled={!manualTTN || isNPBusy}
                >
                  {isNPBusy ? <RefreshCw size={16} className="animate-spin mx-auto" /> : 'Прив’язати'}
                </AppleButton>
              </div>
            </div>
          </AppleCard>
        </div>
      )}

      {/* Add Item Modal */}
      {showAddItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in">
          <AppleCard className="w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-black/5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-black text-white">
                  <Plus size={20} />
                </div>
                <h2 className="text-xl font-bold">Додати товар до замовлення</h2>
              </div>
              <button onClick={() => setShowAddItemModal(false)} className="p-2 rounded-full hover:bg-black/5 transition-colors">
                <X size={20} className="text-black/40" />
              </button>
            </div>
            
            <div className="p-6 border-b border-black/5">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={18} />
                <input 
                  autoFocus
                  type="text" 
                  placeholder="Пошук за назвою або SKU..." 
                  className="w-full bg-black/5 border-none rounded-xl py-3 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-black/5 transition-all"
                  value={addItemSearch}
                  onChange={(e) => {
                    setAddItemSearch(e.target.value);
                    if (e.target.value.length > 2) {
                      setIsSearchingProducts(true);
                      fetch(`/api/products?limit=10&search=${encodeURIComponent(e.target.value)}`)
                        .then(r => r.json())
                        .then(data => {
                          if (data.success) setAddItemResults(data.items);
                          setIsSearchingProducts(false);
                        });
                    } else {
                      setAddItemResults([]);
                    }
                  }}
                />
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              {isSearchingProducts ? (
                <div className="flex flex-col items-center justify-center py-12 text-black/20">
                  <RefreshCw size={32} className="animate-spin mb-4" />
                  <p className="text-sm font-medium">Пошук товарів...</p>
                </div>
              ) : addItemResults.length > 0 ? (
                <div className="space-y-4">
                  {addItemResults.map(p => (
                    <div key={p.id} className="p-4 rounded-2xl border border-black/5 hover:border-black/10 transition-all">
                      <div className="flex items-start gap-4">
                        <div className="w-16 h-16 rounded-xl bg-black/5 flex items-center justify-center overflow-hidden shrink-0">
                          {(p.images?.[0]?.src || p.photoUrl) ? (
                            <img src={p.images?.[0]?.src || p.photoUrl} alt={p.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <Package size={24} className="text-black/20" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-sm truncate">{p.name}</h3>
                          <p className="text-xs text-black/40 font-mono mb-2">{p.sku}</p>
                          <div className="flex items-center gap-4">
                            <span className="text-xs font-bold text-emerald-600">{p.price} грн</span>
                            <span className="text-xs text-black/40">На складі: {p.inStockQty}</span>
                          </div>
                        </div>
                        {!p.variationsData || p.variationsData.length === 0 ? (
                          <AppleButton 
                            className="py-1.5 px-4 text-xs"
                            onClick={() => handleAddItem(p)}
                          >
                            Вибрати
                          </AppleButton>
                        ) : null}
                      </div>
                      
                      {p.variationsData && p.variationsData.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-black/5 grid grid-cols-2 gap-2">
                          {p.variationsData.map((v: any) => (
                            <button 
                              key={v.id}
                              onClick={() => handleAddItem(p, v)}
                              className="flex items-center justify-between p-2 rounded-lg bg-black/5 hover:bg-black/10 transition-colors text-left"
                            >
                              <div className="min-w-0">
                                <p className="text-[10px] font-bold truncate">{v.attributes.map((a: any) => a.option).join(', ')}</p>
                                <p className="text-[8px] text-black/40 font-mono">{v.sku}</p>
                              </div>
                              <span className="text-[10px] font-bold text-emerald-600 ml-2">{v.price} грн</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : addItemSearch.length > 2 ? (
                <div className="flex flex-col items-center justify-center py-12 text-black/20">
                  <Package size={32} className="mb-4" />
                  <p className="text-sm font-medium">Товарів не знайдено</p>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-black/20">
                  <Search size={32} className="mb-4" />
                  <p className="text-sm font-medium">Введіть назву або SKU для пошуку</p>
                </div>
              )}
            </div>
          </AppleCard>
        </div>
      )}

      {/* Copy Toast */}
      {copyToast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] font-bold uppercase tracking-widest px-6 py-3 rounded-full shadow-2xl animate-in fade-in slide-in-from-bottom-4 z-[100]">
          Скопійовано
        </div>
      )}
    </div>
  );
}
