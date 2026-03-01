import { Product, Order, Reservation, OrderStatus, OrderItem, ReservationStatus, BankTransaction, StatusConfig, InventoryDoc, InventoryLine, StockMovement, NPSettings, ProductionOrder, Worker, ProductionStatus, AppUser, UserRole, Customer, Notification, Material, MaterialReceipt } from '../domain/types';

import { authFetch } from '../utils/authFetch';

const STORAGE_KEY = 'theothers_crm_v1';
const ROLE_STORAGE_KEY = 'theothers_role';

interface AppState {
  products: Product[];
  orders: Order[];
  reservations: Reservation[];
  bankTransactions: BankTransaction[];
  statusConfigs: StatusConfig[];
  inventoryDocs: InventoryDoc[];
  stockMovements: StockMovement[];
  materials: Material[];
  materialReceipts: MaterialReceipt[];
  npSettings: NPSettings;
  productionOrders: ProductionOrder[];
  workers: Worker[];
  currentUser: AppUser;
  customers: Customer[];
  notifications: Notification[];
  serverReady: boolean;
  serverWarming: boolean;
  lastWarmupError: string | null;
}

type Listener = () => void;
let listeners: Listener[] = [];

const SEED_PRODUCTS: Product[] = [
  { id: 'p1', name: 'Кросівки Nike Air Max', sku: 'NK-AM-001', barcode: '123456789012', price: 2900, photoUrl: '', inStockQty: 15 },
  { id: 'p2', name: 'Футболка Adidas Performance', sku: 'AD-TS-002', barcode: '223456789012', price: 850, photoUrl: '', inStockQty: 40 },
  { id: 'p3', name: 'Рюкзак Puma Street', sku: 'PM-BP-003', barcode: '323456789012', price: 1200, photoUrl: '', inStockQty: 10 },
  { id: 'p4', name: 'Худі Jordan Essentials', sku: 'JD-HD-004', barcode: '423456789012', price: 2100, photoUrl: '', inStockQty: 8 },
  { id: 'p5', name: 'Шорти Reebok Sport', sku: 'RB-SH-005', barcode: '523456789012', price: 750, photoUrl: '', inStockQty: 25 },
  { id: 'p6', name: 'Кепка New Era 59Fifty', sku: 'NE-CP-006', barcode: '623456789012', price: 950, photoUrl: '', inStockQty: 12 },
  { id: 'p7', name: 'Шкарпетки Nike (3 пари)', sku: 'NK-SK-007', barcode: '723456789012', price: 450, photoUrl: '', inStockQty: 100 },
  { id: 'p8', name: 'Куртка The North Face', sku: 'NF-JK-008', barcode: '823456789012', price: 5800, photoUrl: '', inStockQty: 5 },
  { id: 'p9', name: 'Штани Levi\'s 501', sku: 'LV-PT-009', barcode: '923456789012', price: 2400, photoUrl: '', inStockQty: 18 },
  { id: 'p10', name: 'Сумка Guess Luxe', sku: 'GS-BG-010', barcode: '023456789012', price: 3600, photoUrl: '', inStockQty: 7 },
];

const SEED_CUSTOMERS: Customer[] = [
  { id: 'c1', fullName: 'тест тест', phone: '+380991234567', email: 'test@example.com', city: 'Київ', createdAt: '2026-02-20T10:00:00Z' },
  { id: 'c2', fullName: 'Олексій Іванов', phone: '+380671112233', email: 'alex@example.com', city: 'Львів', createdAt: '2026-02-21T11:00:00Z' },
  { id: 'c3', fullName: 'Марія Петренко', phone: '+380504445566', email: 'maria@example.com', city: 'Одеса', createdAt: '2026-02-22T12:00:00Z' },
  { id: 'c4', fullName: 'Іван Коваленко', phone: '+380637778899', email: 'ivan@example.com', city: 'Харків', createdAt: '2026-02-23T13:00:00Z' },
  { id: 'c5', fullName: 'Олена Сидоренко', phone: '+380950001122', email: 'olena@example.com', city: 'Дніпро', createdAt: '2026-02-24T14:00:00Z' },
];

const SEED_ORDERS: Order[] = [
  {
    id: 23418,
    source: 'WooCommerce',
    createdAt: '2026-02-25T19:48:00Z',
    status: 'В роботі',
    customer: { name: 'тест тест', phone: '+380991234567', email: 'test@example.com', city: 'Київ' },
    customerId: 'c1',
    paymentMethod: 'cod',
    paymentMethodTitle: 'Накладений платіж (аванс 100 грн)',
    items: [{ productId: 'p1', sku: 'NK-AM-001', barcode: '123456789012', name: 'Кросівки Nike Air Max', qty: 1, unitPrice: 2900 }],
    statusHistory: [{ status: 'Нове', timestamp: '2026-02-25T19:48:00Z', actor: 'system' }, { status: 'В роботі', timestamp: '2026-02-25T20:00:00Z', actor: 'manager' }]
  },
  {
    id: 23419,
    source: 'Viber',
    createdAt: '2026-02-25T18:30:00Z',
    status: 'Відправлено',
    customer: { name: 'Олексій Іванов', phone: '+380671112233', email: 'alex@example.com', city: 'Львів' },
    customerId: 'c2',
    paymentMethod: 'card',
    paymentMethodTitle: 'Оплата на карту',
    items: [{ productId: 'p2', sku: 'AD-TS-002', barcode: '223456789012', name: 'Футболка Adidas Performance', qty: 2, unitPrice: 850 }],
    trackingNumber: '20450000000000',
    statusHistory: [{ status: 'Нове', timestamp: '2026-02-25T18:30:00Z', actor: 'system' }, { status: 'Відправлено', timestamp: '2026-02-25T21:00:00Z', actor: 'manager' }]
  },
  {
    id: 23420,
    source: 'Telegram',
    createdAt: '2026-02-25T17:15:00Z',
    status: 'Скасовано',
    customer: { name: 'Марія Петренко', phone: '+380504445566', email: 'maria@example.com', city: 'Одеса' },
    customerId: 'c3',
    paymentMethod: 'cod',
    paymentMethodTitle: 'Накладений платіж',
    items: [{ productId: 'p3', sku: 'PM-BP-003', barcode: '323456789012', name: 'Рюкзак Puma Street', qty: 1, unitPrice: 1200 }],
    statusHistory: [{ status: 'Нове', timestamp: '2026-02-25T17:15:00Z', actor: 'system' }, { status: 'Скасовано', timestamp: '2026-02-25T18:00:00Z', actor: 'manager' }]
  },
  {
    id: 23421,
    source: 'Ручне',
    createdAt: '2026-02-25T16:00:00Z',
    status: 'Нове',
    customer: { name: 'Іван Коваленко', phone: '+380637778899', email: 'ivan@example.com', city: 'Харків' },
    customerId: 'c4',
    paymentMethod: 'card',
    paymentMethodTitle: 'Оплата на карту',
    items: [{ productId: 'p7', sku: 'NK-SK-007', barcode: '723456789012', name: 'Шкарпетки Nike (3 пари)', qty: 1, unitPrice: 450 }],
    statusHistory: [{ status: 'Нове', timestamp: '2026-02-25T16:00:00Z', actor: 'system' }]
  },
  {
    id: 23422,
    source: 'WooCommerce',
    createdAt: '2026-02-25T15:30:00Z',
    status: 'Нове',
    customer: { name: 'Олена Сидоренко', phone: '+380950001122', email: 'olena@example.com', city: 'Дніпро' },
    customerId: 'c5',
    paymentMethod: 'cod',
    paymentMethodTitle: 'Накладений платіж',
    items: [{ productId: 'p4', sku: 'JD-HD-004', barcode: '423456789012', name: 'Худі Jordan Essentials', qty: 1, unitPrice: 2100 }],
    statusHistory: [{ status: 'Нове', timestamp: '2026-02-25T15:30:00Z', actor: 'system' }]
  }
];

const SEED_RESERVATIONS: Reservation[] = [
  { id: 'r1', orderId: 23418, productId: 'p1', sku: 'NK-AM-001', barcode: '123456789012', qtyReserved: 1, createdAt: '2026-02-25T19:48:00Z', status: 'active' },
  { id: 'r2', orderId: 23419, productId: 'p2', sku: 'AD-TS-002', barcode: '223456789012', qtyReserved: 2, createdAt: '2026-02-25T18:30:00Z', status: 'consumed' },
  { id: 'r3', orderId: 23420, productId: 'p3', sku: 'PM-BP-003', barcode: '323456789012', qtyReserved: 1, createdAt: '2026-02-25T17:15:00Z', status: 'released' },
  { id: 'r4', orderId: 23421, productId: 'p7', sku: 'NK-SK-007', barcode: '723456789012', qtyReserved: 1, createdAt: '2026-02-25T16:00:00Z', status: 'active' },
  { id: 'r5', orderId: 23422, productId: 'p4', sku: 'JD-HD-004', barcode: '423456789012', qtyReserved: 1, createdAt: '2026-02-25T15:30:00Z', status: 'active' },
];

const SEED_TRANSACTIONS: BankTransaction[] = [
  { id: 't1', provider: 'Monobank', occurredAt: '2026-02-25T19:50:00Z', amount: 100, currency: 'UAH', payerName: 'тест тест', description: 'Аванс за замовлення', externalRef: 'ref1', linkedOrderId: 23418 },
  { id: 't2', provider: 'Monobank', occurredAt: '2026-02-25T18:35:00Z', amount: 1700, currency: 'UAH', payerName: 'Олексій Іванов', description: 'Оплата замовлення 23419', externalRef: 'ref2', linkedOrderId: 23419 },
  { id: 't3', provider: 'Monobank', occurredAt: '2026-02-25T10:00:00Z', amount: 450, currency: 'UAH', payerName: 'Іван Коваленко', description: 'Переказ', externalRef: 'ref3', linkedOrderId: null },
  { id: 't4', provider: 'Monobank', occurredAt: '2026-02-25T09:30:00Z', amount: 2100, currency: 'UAH', payerName: 'Олена Сидоренко', description: 'Оплата', externalRef: 'ref4', linkedOrderId: null },
  { id: 't5', provider: 'Monobank', occurredAt: '2026-02-25T08:15:00Z', amount: 500, currency: 'UAH', payerName: 'Невідомий', description: 'Поповнення', externalRef: 'ref5', linkedOrderId: null },
  { id: 't6', provider: 'Monobank', occurredAt: '2026-02-24T22:00:00Z', amount: 1200, currency: 'UAH', payerName: 'Марія Петренко', description: 'Повернення', externalRef: 'ref6', linkedOrderId: null },
];

const SEED_STATUS_CONFIGS: StatusConfig[] = [
  { name: 'Нове', isFinal: false },
  { name: 'В роботі', isFinal: false },
  { name: 'На відправку', isFinal: false },
  { name: 'Відправлено', isFinal: false },
  { name: 'Завершено', isFinal: true },
  { name: 'Скасовано', isFinal: true },
];

const SEED_WORKERS: Worker[] = [
  { id: 'w1', name: 'Олександр (Закрійник)', role: 'майстер' },
  { id: 'w2', name: 'Ірина (Швея)', role: 'майстер' },
  { id: 'w3', name: 'Михайло (Збірка)', role: 'майстер' },
  { id: 'w4', name: 'Олена (Контроль)', role: 'контроль' },
];

let state: AppState = {
  products: SEED_PRODUCTS,
  orders: SEED_ORDERS,
  reservations: SEED_RESERVATIONS,
  bankTransactions: SEED_TRANSACTIONS,
  statusConfigs: SEED_STATUS_CONFIGS,
  inventoryDocs: [],
  stockMovements: [],
  materials: [],
  materialReceipts: [],
  npSettings: {
    senderRef: '',
    contactSenderRef: '',
    senderPhone: '',
    citySenderRef: '',
    warehouseSenderRef: '',
    defaults: {
      cargoType: 'Parcel',
      deliveryPayerType: 'Sender',
      paymentMethod: 'Cash',
      backwardDeliveryEnabled: false,
      backwardDeliveryPayerType: 'Recipient',
      seatsAmount: 1,
      declaredCostMode: 'items_total',
      declaredCostFixed: null,
      descriptionMode: 'name_qty',
      descriptionFixed: null,
      additionalInfoMode: 'none',
      manualProcessingEnabled: false,
      packagingEnabled: false,
      controlPayment: false
    }
  },
  productionOrders: [],
  workers: SEED_WORKERS,
  currentUser: { id: 'u1', name: 'Admin', role: 'admin' },
  customers: SEED_CUSTOMERS,
  serverReady: false,
  serverWarming: false,
  lastWarmupError: null,
  notifications: [],
};

function save() {
  try {
    const persistState = {
      statusConfigs: state.statusConfigs,
      npSettings: state.npSettings,
      currentUser: state.currentUser,
      serverReady: state.serverReady,
      serverWarming: state.serverWarming,
      lastWarmupError: state.lastWarmupError,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistState));
  } catch (e) {
    console.warn('LocalStorage quota exceeded or unavailable', e);
  }
}

function load() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const loaded = JSON.parse(saved);
      state = {
        ...state,
        ...loaded,
        // Ensure arrays are not overwritten by undefined if they weren't in persistState
        products: Array.isArray(loaded.products) ? loaded.products : state.products,
        orders: Array.isArray(loaded.orders) ? loaded.orders : state.orders,
        reservations: Array.isArray(loaded.reservations) ? loaded.reservations : state.reservations,
        bankTransactions: Array.isArray(loaded.bankTransactions) ? loaded.bankTransactions : state.bankTransactions,
        inventoryDocs: Array.isArray(loaded.inventoryDocs) ? loaded.inventoryDocs : state.inventoryDocs,
        stockMovements: Array.isArray(loaded.stockMovements) ? loaded.stockMovements : state.stockMovements,
        materials: Array.isArray(loaded.materials) ? loaded.materials : state.materials,
        materialReceipts: Array.isArray(loaded.materialReceipts) ? loaded.materialReceipts : state.materialReceipts,
        productionOrders: Array.isArray(loaded.productionOrders) ? loaded.productionOrders : state.productionOrders,
        workers: Array.isArray(loaded.workers) ? loaded.workers : state.workers,
        customers: Array.isArray(loaded.customers) ? loaded.customers : state.customers,
        notifications: Array.isArray(loaded.notifications) ? loaded.notifications : state.notifications,
        statusConfigs: Array.isArray(loaded.statusConfigs) ? loaded.statusConfigs : SEED_STATUS_CONFIGS,
      };
      
      if (!state.currentUser) {
        state.currentUser = { id: 'u1', name: 'Admin', role: 'admin' };
      }
      if (!state.npSettings) {
        state.npSettings = {
          senderRef: '',
          contactSenderRef: '',
          senderPhone: '',
          citySenderRef: '',
          warehouseSenderRef: '',
          defaults: {
            cargoType: 'Parcel',
            deliveryPayerType: 'Recipient',
            paymentMethod: 'Cash',
            backwardDeliveryEnabled: false,
            backwardDeliveryPayerType: 'Recipient',
            seatsAmount: 1,
            declaredCostMode: 'items_total',
            declaredCostFixed: null,
            descriptionMode: 'template',
            descriptionFixed: null,
            descriptionTemplate: '{{orderNumber}}',
            additionalInfoMode: 'none',
            manualProcessingEnabled: false,
            packagingEnabled: false,
            controlPayment: false
          }
        };
      }
    } catch (e) {
      console.error('Failed to load state', e);
    }
  }

  // Load role from separate storage key (priority)
  try {
    const savedRole = localStorage.getItem(ROLE_STORAGE_KEY) as UserRole;
    if (savedRole && (savedRole === 'admin' || savedRole === 'production')) {
      state.currentUser.role = savedRole;
      state.currentUser.name = savedRole === 'admin' ? 'Admin' : 'Production';
    } else {
      // Default to admin if missing/invalid
      state.currentUser.role = 'admin';
      state.currentUser.name = 'Admin';
      localStorage.setItem(ROLE_STORAGE_KEY, 'admin');
    }
  } catch (e) {
    console.warn('Failed to access ROLE_STORAGE_KEY', e);
  }
}

load();

function notify() {
  listeners.forEach(l => l());
}

const warehouseCache = new Map<string, { data: any[], timestamp: number }>();

export const appStore = {
  subscribe: (listener: Listener) => {
    listeners.push(listener);
    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  },

  getCurrentUser: () => state.currentUser,
  setRole: (role: UserRole) => {
    state.currentUser.role = role;
    state.currentUser.name = role === 'admin' ? 'Admin' : 'Production';
    localStorage.setItem(ROLE_STORAGE_KEY, role);
    save();
    notify();
  },
  isAdmin: () => state.currentUser.role === 'admin',
  isProduction: () => state.currentUser.role === 'production',
  isServerReady: () => state.serverReady,
  getServerWarming: () => state.serverWarming,
  getLastWarmupError: () => state.lastWarmupError,

  // --- Notifications ---
  getNotifications: () => state.notifications.sort((a, b) => b.createdAt - a.createdAt),

  addNotification: (notification: Omit<Notification, 'id' | 'createdAt' | 'read'>) => {
    const newNotification: Notification = {
      ...notification,
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      read: false,
    };
    state.notifications = [newNotification, ...state.notifications].slice(0, 200);
    notify();

    const toastEvent = new CustomEvent('show-toast', { detail: { type: 'info', message: newNotification.title } });
    window.dispatchEvent(toastEvent);
  },

  markNotificationAsRead: (id: string) => {
    const notification = state.notifications.find(n => n.id === id);
    if (notification) {
      notification.read = true;
      notify();
    }
  },

  markAllNotificationsAsRead: () => {
    state.notifications.forEach(n => n.read = true);
    notify();
  },

  clearNotifications: () => {
    state.notifications = [];
    notify();
  },


  checkServerHealth: async () => {
    state.serverWarming = true;
    state.lastWarmupError = null;
    notify();
    
    try {
      const res = await authFetch('/health');
      if (!res.ok) throw new Error('Server returned ' + res.status);
      state.serverReady = true;
      state.serverWarming = false;
    } catch (e: any) {
      state.serverReady = false;
      state.serverWarming = false;
      state.lastWarmupError = e.message || 'Сервер не відповідає';
    }
    notify();
  },

  // Customers
  getCustomers: () => Array.isArray(state.customers) ? [...state.customers] : [],
  
  getCustomerById: (id: string) => Array.isArray(state.customers) ? state.customers.find(c => c.id === id) : undefined,
  
  upsertCustomer: (customerData: Partial<Customer> & { fullName: string }) => {
    if (customerData.id) {
      const idx = state.customers.findIndex(c => c.id === customerData.id);
      if (idx !== -1) {
        state.customers[idx] = { ...state.customers[idx], ...customerData };
        save();
        return state.customers[idx];
      }
    }
    
    const newCustomer: Customer = {
      id: `c${Date.now()}`,
      fullName: customerData.fullName,
      phone: customerData.phone,
      email: customerData.email,
      instagram: customerData.instagram,
      city: customerData.city,
      notes: customerData.notes,
      createdAt: new Date().toISOString()
    };
    state.customers.push(newCustomer);
    save();
    return newCustomer;
  },

  getOrdersByCustomer: (customerId: string) => {
    return state.orders
      .filter(o => o.customerId === customerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getCustomerStats: (customerId: string) => {
    const orders = appStore.getOrdersByCustomer(customerId);
    const ordersCount = orders.length;
    
    // Revenue without delivery (assuming unitPrice * qty is revenue)
    const totalRevenue = orders.reduce((sum, order) => {
      if (order.status === 'Скасовано') return sum;
      return sum + order.items.reduce((itemSum, item) => itemSum + (item.qty * item.unitPrice), 0);
    }, 0);

    const paidAmount = orders.reduce((sum, order) => {
      return sum + appStore.getOrderPaidAmount(order.id);
    }, 0);

    const lastOrderDate = orders.length > 0 ? orders[0].createdAt : null;

    return { ordersCount, totalRevenue, paidAmount, lastOrderDate };
  },

  matchOrCreateCustomer: (orderCustomer: { name: string, phone?: string, email?: string, city?: string }) => {
    // Priority: phone -> email -> fullName
    let matched = null;
    
    if (orderCustomer.phone) {
      const cleanPhone = orderCustomer.phone.replace(/\D/g, '');
      matched = state.customers.find(c => c.phone && c.phone.replace(/\D/g, '') === cleanPhone);
    }
    
    if (!matched && orderCustomer.email) {
      matched = state.customers.find(c => c.email && c.email.toLowerCase() === orderCustomer.email!.toLowerCase());
    }
    
    if (!matched && orderCustomer.name) {
      matched = state.customers.find(c => c.fullName.toLowerCase() === orderCustomer.name.toLowerCase());
    }
    
    if (matched) {
      return matched.id;
    }
    
    // Create new
    const newCustomer = appStore.upsertCustomer({
      fullName: orderCustomer.name || 'Невідомий клієнт',
      phone: orderCustomer.phone,
      email: orderCustomer.email,
      city: orderCustomer.city
    });
    
    return newCustomer.id;
  },

  getProducts: () => Array.isArray(state.products) ? [...state.products] : [],
  getOrders: () => Array.isArray(state.orders) ? [...state.orders].sort((a, b) => b.id - a.id) : [],
  getReservations: () => Array.isArray(state.reservations) ? [...state.reservations] : [],
  getBankTransactions: () => Array.isArray(state.bankTransactions) ? [...state.bankTransactions].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)) : [],
  
  getOrderById: (id: number) => state.orders.find(o => o.id === id),

  // Reports
  getSalesReport: (filters?: { fromDate?: string, toDate?: string }) => {
    let filteredOrders = [...state.orders];
    
    if (filters?.fromDate) {
      filteredOrders = filteredOrders.filter(o => o.createdAt >= filters.fromDate!);
    }
    if (filters?.toDate) {
      // Add 1 day to include the whole toDate
      const toDateObj = new Date(filters.toDate);
      toDateObj.setDate(toDateObj.getDate() + 1);
      filteredOrders = filteredOrders.filter(o => new Date(o.createdAt) < toDateObj);
    }

    const ordersCount = filteredOrders.length;
    
    let totalRevenue = 0;
    let completedCount = 0;
    let canceledCount = 0;
    let paidAmount = 0;

    filteredOrders.forEach(order => {
      if (order.status === 'Скасовано') {
        canceledCount++;
      } else {
        if (order.status === 'Завершено') {
          completedCount++;
        }
        
        const orderRevenue = order.items.reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
        totalRevenue += orderRevenue;
      }
      
      paidAmount += appStore.getOrderPaidAmount(order.id);
    });

    // Average check is based on non-canceled orders
    const validOrdersCount = ordersCount - canceledCount;
    const averageCheck = validOrdersCount > 0 ? Math.round(totalRevenue / validOrdersCount) : 0;

    return {
      orders: filteredOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      totals: {
        ordersCount,
        totalRevenue,
        paidAmount,
        averageCheck,
        completedCount,
        canceledCount
      }
    };
  },

  getSalesByDay: (filters?: { fromDate?: string, toDate?: string }) => {
    const report = appStore.getSalesReport(filters);
    
    const dailyData: Record<string, { date: string, ordersCount: number, totalRevenue: number }> = {};
    
    report.orders.forEach(order => {
      const date = order.createdAt.split('T')[0];
      if (!dailyData[date]) {
        dailyData[date] = { date, ordersCount: 0, totalRevenue: 0 };
      }
      
      dailyData[date].ordersCount++;
      
      if (order.status !== 'Скасовано') {
        const orderRevenue = order.items.reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
        dailyData[date].totalRevenue += orderRevenue;
      }
    });

    return Object.values(dailyData).sort((a, b) => b.date.localeCompare(a.date));
  },

  // Selectors
  getActiveReservedQty: (productId: string) => {
    return state.reservations
      .filter(r => r.productId === productId && (r.status === 'active' || r.status === 'active_partial'))
      .reduce((sum, r) => sum + r.qtyReserved, 0);
  },

  getAvailableQty: (productId: string) => {
    const product = state.products.find(p => p.id === productId);
    if (!product) return 0;
    return product.inStockQty - appStore.getActiveReservedQty(productId);
  },

  canReserve: (items: OrderItem[]) => {
    return items.every(item => item.qty <= appStore.getAvailableQty(item.productId));
  },

  canShip: (orderId: number) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return false;
    
    return order.items.every(item => {
      const activeRes = state.reservations.find(r => 
        r.orderId === orderId && 
        r.productId === item.productId && 
        (r.status === 'active' || r.status === 'active_partial')
      );
      const reservedByThisOrder = activeRes ? activeRes.qtyReserved : 0;
      const availableOther = appStore.getAvailableQty(item.productId);
      
      // Total available for this order is what's free + what it already reserved
      return item.qty <= (availableOther + reservedByThisOrder);
    });
  },

  // Bank Transactions
  importBankTransactions: (transactions: BankTransaction[]) => {
    let newPaymentsCount = 0;
    transactions.forEach(t => {
      const exists = state.bankTransactions.some(bt => bt.externalRef === t.externalRef || bt.id === t.id);
      if (!exists) {
        state.bankTransactions.push(t);
        newPaymentsCount++;
      }
    });
    if (newPaymentsCount > 0) {
      appStore.addNotification({
        type: 'payment',
        title: `Імпортовано ${newPaymentsCount} нових платежів`,
      });
    }
    save();
  },

  getUnlinkedTransactions: () => {
    return state.bankTransactions.filter(t => t.linkedOrderId === null);
  },

  linkTransactionToOrder: async (transactionId: string, orderId: number) => {
    try {
      const res = await fetch('/api/payments/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId, orderId })
      });
      const data = await res.json();
      if (!data.success) return { success: false, message: data.errors?.[0] || 'Помилка прив’язки' };
      
      // Update local state
      const transaction = state.bankTransactions.find(t => t.id === transactionId);
      if (transaction) {
        transaction.linkedOrderId = orderId;
      }
      const order = state.orders.find(o => o.id === orderId);
      if (order) {
        if (!order.paymentIds) order.paymentIds = [];
        if (!order.paymentIds.includes(transactionId)) order.paymentIds.push(transactionId);
      }
      
      listeners.forEach(l => l());
      return { success: true };
    } catch (e: any) {
      return { success: false, message: e.message };
    }
  },

  getOrderPayments: (orderId: number) => {
    return state.bankTransactions.filter(t => t.linkedOrderId === orderId);
  },

  getOrderPaidAmount: (orderId: number) => {
    return appStore.getOrderPayments(orderId).reduce((sum, t) => sum + t.amount, 0);
  },

  unlinkTransactionFromOrder: async (transactionId: string) => {
    try {
      const transaction = state.bankTransactions.find(t => t.id === transactionId);
      if (!transaction) return { success: false, message: 'Транзакцію не знайдено' };
      
      if (transaction.linkedOrderId !== null) {
        const order = state.orders.find(o => o.id === transaction.linkedOrderId);
        if (order) {
          const config = state.statusConfigs.find(c => c.name === order.status);
          if (config?.isFinal) {
            return { success: false, message: 'Неможливо відв’язати платіж від замовлення у фінальному статусі' };
          }
        }
      }

      const res = await fetch('/api/payments/unlink', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId })
      });
      const data = await res.json();
      if (!data.success) return { success: false, message: data.errors?.[0] || 'Помилка відв’язки' };

      // Update local state
      const linkedOrderId = transaction.linkedOrderId;
      transaction.linkedOrderId = null;
      if (linkedOrderId) {
        const order = state.orders.find(o => o.id === linkedOrderId);
        if (order && order.paymentIds) {
          order.paymentIds = order.paymentIds.filter(id => id !== transactionId);
        }
      }

      listeners.forEach(l => l());
      return { success: true };
    } catch (e: any) {
      return { success: false, message: e.message };
    }
  },
  
  createManualOrder: (orderDraft: Omit<Order, 'id' | 'createdAt' | 'statusHistory' | 'customerId'>) => {
    const newId = Math.max(...state.orders.map(o => o.id), 0) + 1;
    const createdAt = new Date().toISOString();
    
    const customerId = appStore.matchOrCreateCustomer(orderDraft.customer);
    
    const newOrder: Order = {
      ...orderDraft,
      id: newId,
      createdAt,
      customerId,
      paymentMethod: orderDraft.paymentMethod || 'card',
      statusHistory: [{ status: 'Нове', timestamp: createdAt, actor: 'manager' }]
    };
    state.orders.push(newOrder);
    
    // Partial Reserve Logic
    newOrder.items.forEach(item => {
      const available = appStore.getAvailableQty(item.productId);
      const qtyToReserve = Math.min(item.qty, Math.max(0, available));
      const status: ReservationStatus = qtyToReserve < item.qty ? 'active_partial' : 'active';

      if (qtyToReserve > 0 || item.qty > 0) {
        state.reservations.push({
          id: Math.random().toString(36).substr(2, 9),
          orderId: newId,
          productId: item.productId,
          sku: item.sku,
          barcode: item.barcode,
          qtyReserved: qtyToReserve,
          createdAt: newOrder.createdAt,
          status: status
        });
      }
    });
    
    save();
    return newOrder;
  },

  importWooOrder: (wooPayload: any) => {
    // Check if exists
    if (state.orders.some(o => o.id === wooPayload.id)) {
      return;
    }

    const createdAt = wooPayload.date_created || new Date().toISOString();
    
    const shippingLines = wooPayload.shipping_lines || [];
    const meta = shippingLines[0]?.meta_data || [];
    const npCityRef = meta.find((m: any) => m.key === 'wcus_city_ref')?.value;
    const npWarehouseRef = meta.find((m: any) => m.key === 'wcus_warehouse_ref')?.value;

    const billing = wooPayload.billing || {};
    const customer = {
      name: `${billing.first_name || ''} ${billing.last_name || ''}`.trim() || 'WooCommerce Customer',
      phone: billing.phone || '',
      email: billing.email || '',
      city: billing.city || ''
    };

    const customerId = appStore.matchOrCreateCustomer(customer);

    const newOrder: Order = {
      id: wooPayload.id,
      source: 'WooCommerce',
      createdAt,
      status: 'Нове',
      customer,
      customerId,
      paymentMethod: wooPayload.payment_method === 'cod' ? 'cod' : 'card',
      paymentMethodTitle: wooPayload.payment_method_title || '',
      items: wooPayload.line_items.map((li: any) => {
        // Try to get image from line item or from existing products
        let photoUrl = li.image?.src || '';
        if (!photoUrl) {
          const existing = state.products.find(p => p.id === li.product_id.toString());
          if (existing) photoUrl = existing.photoUrl;
        }

        return {
          productId: li.product_id.toString(),
          sku: li.sku || '',
          barcode: '',
          name: li.name,
          qty: li.quantity,
          unitPrice: parseFloat(li.price),
          photoUrl // We might need to add this to OrderItem type or just use it if we can
        };
      }),
      delivery: {
        cityRef: npCityRef,
        warehouseRef: npWarehouseRef,
        cityName: billing.city || ''
      },
      npCityRef,
      npWarehouseRef,
      statusHistory: [{ status: 'Нове', timestamp: createdAt, actor: 'system' }]
    };
    state.orders.push(newOrder);
    
    // Partial Reserve Logic
    newOrder.items.forEach(item => {
      const available = appStore.getAvailableQty(item.productId);
      const qtyToReserve = Math.min(item.qty, Math.max(0, available));
      const status: ReservationStatus = qtyToReserve < item.qty ? 'active_partial' : 'active';

      state.reservations.push({
        id: Math.random().toString(36).substr(2, 9),
        orderId: newOrder.id,
        productId: item.productId,
        sku: item.sku,
        barcode: '',
        qtyReserved: qtyToReserve,
        createdAt: newOrder.createdAt,
        status: status
      });
    });
    
    save();
    notify();
  },

  importWooProduct: (wooProduct: any) => {
    const id = wooProduct.id.toString();
    const exists = state.products.find(p => p.id === id);
    if (exists) {
      exists.name = wooProduct.name;
      exists.sku = wooProduct.sku || '';
      exists.price = parseFloat(wooProduct.price || '0');
      exists.photoUrl = wooProduct.images?.[0]?.src || '';
      // We don't overwrite stock from Woo automatically unless requested
    } else {
      state.products.push({
        id,
        name: wooProduct.name,
        sku: wooProduct.sku || '',
        barcode: '',
        price: parseFloat(wooProduct.price || '0'),
        photoUrl: wooProduct.images?.[0]?.src || '',
        inStockQty: wooProduct.stock_quantity || 0
      });
    }
    save();
    notify();
  },

  setOrderStatus: (orderId: number, nextStatus: OrderStatus) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return { success: false, message: 'Замовлення не знайдено' };

    const oldStatus = order.status;
    if (oldStatus === nextStatus) return { success: true };

    // Guardrail: Prevent backward transitions from "Відправлено"
    // Allowed: Відправлено -> Завершено, Відправлено -> Скасовано (maybe? prompt says "Exception: allow going from 'Відправлено' -> 'Завершено' (normal)")
    // Let's stick to the prompt: only allow "Завершено" if already shipped.
    if (oldStatus === 'Відправлено' && nextStatus !== 'Завершено') {
      return { success: false, message: 'Замовлення вже відправлено. Дозволено лише перехід у статус "Завершено".' };
    }

    // Guardrail for Shipping
    if (nextStatus === 'Відправлено') {
      if (!order.trackingNumber) {
        return { success: false, message: 'Необхідно вказати номер ТТН перед відправленням' };
      }
      if (!appStore.canShip(orderId)) {
        return { success: false, message: 'Недостатньо товару на складі для відправлення' };
      }
    }

    order.status = nextStatus;
    order.statusHistory.push({
      status: nextStatus,
      timestamp: new Date().toISOString(),
      actor: 'manager'
    });

    // Shipping side-effects (Idempotency check: oldStatus !== 'Відправлено')
    if (nextStatus === 'Відправлено' && oldStatus !== 'Відправлено') {
      const orderReserves = state.reservations.filter(r => 
        r.orderId === orderId && (r.status === 'active' || r.status === 'active_partial')
      );
      
      // Consume reservations and decrement stock + log movement
      order.items.forEach(item => {
        const res = orderReserves.find(r => r.productId === item.productId);
        if (res) res.status = 'consumed';
        
        const product = state.products.find(p => p.id === item.productId);
        if (product) {
          const qtyBefore = product.inStockQty;
          product.inStockQty -= item.qty;
          
          state.stockMovements.push({
            id: Math.random().toString(36).substr(2, 9),
            createdAt: new Date().toISOString(),
            sourceType: 'shipment',
            sourceId: orderId.toString(),
            productId: product.id,
            sku: product.sku,
            barcode: product.barcode,
            qtyDelta: -item.qty,
            qtyBefore,
            qtyAfter: product.inStockQty
          });
        }
      });
    } else if (nextStatus === 'Скасовано' && oldStatus !== 'Скасовано' && oldStatus !== 'Відправлено') {
      const orderReserves = state.reservations.filter(r => 
        r.orderId === orderId && (r.status === 'active' || r.status === 'active_partial')
      );
      orderReserves.forEach(res => {
        res.status = 'released';
      });
    }

    save();
    return { success: true };
  },

  updateOrderLogistics: async (orderId: number, logistics: { npCityRef?: string; npCityName?: string; npWarehouseRef?: string; npWarehouseName?: string; isAddressDelivery?: boolean; npStreetRef?: string; npStreetName?: string; npHouse?: string; npFlat?: string }) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return { success: false, message: 'Замовлення не знайдено' };

    Object.assign(order, logistics);
    order.crmEdited = true;
    save();
    return { success: true };
  },

  updateOrderCustomer: (orderId: number, customer: { name: string, phone: string, email: string, city: string }) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return { success: false, message: 'Замовлення не знайдено' };

    order.customer = customer;
    order.crmEdited = true;
    save();
    return { success: true };
  },

  removeReservation: (reservationId: string) => {
    const res = state.reservations.find(r => r.id === reservationId);
    if (res) {
      res.status = 'released';
      save();
    }
  },

  updateReservationQty: (reservationId: string, newQty: number) => {
    const res = state.reservations.find(r => r.id === reservationId);
    if (res) {
      res.qtyReserved = newQty;
      save();
    }
  },

  getStatusConfigs: () => Array.isArray(state.statusConfigs) ? [...state.statusConfigs] : [],
  
  isStatusUsed: (status: OrderStatus) => {
    return Array.isArray(state.orders) && state.orders.some(o => o.status === status);
  },

  updateStatusConfig: (name: OrderStatus, isFinal: boolean) => {
    const config = state.statusConfigs.find(c => c.name === name);
    if (config) {
      config.isFinal = isFinal;
      save();
    }
  },

  // Nova Poshta
  // WooCommerce API
  checkWooSecrets: async () => {
    try {
      const res = await authFetch('/api/secrets/woo', {
        headers: { 'x-admin-token': appStore.getAdminToken() }
      });
      return await res.json();
    } catch (e) {
      return { configured: false };
    }
  },

  saveWooSecrets: async (secrets: { consumerKey: string, consumerSecret: string, storeUrl: string, webhookSecret?: string }) => {
    const res = await authFetch('/api/secrets/woo', {
      method: 'POST',
      body: JSON.stringify(secrets)
    });
    return await res.json();
  },

  checkMonoToken: async () => {
    try {
      const res = await authFetch('/api/secrets/mono');
      const data = await res.json();
      return data.configured;
    } catch (e) {
      console.error('Failed to check mono token', e);
      return false;
    }
  },

  saveMonoToken: async (token: string) => {
    const res = await authFetch('/api/secrets/mono', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
    return await res.json();
  },

  checkMonoAcquiringToken: async () => {
    try {
      const res = await authFetch('/api/secrets/mono_acquiring_token');
      const data = await res.json();
      return data.configured;
    } catch (e) {
      console.error('Failed to check mono acquiring token', e);
      return false;
    }
  },

  saveMonoAcquiringToken: async (token: string) => {
    const res = await authFetch('/api/secrets/mono_acquiring_token', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
    return await res.json();
  },

  testMonoAcquiringToken: async () => {
    const res = await authFetch('/api/mono/acquiring/pubkey');
    return await res.json();
  },

  getMonoAutoMarkPaid: async () => {
    try {
      const res = await authFetch('/api/secrets/mono_auto_mark_paid');
      const data = await res.json();
      return data.value !== 'false'; // default true
    } catch (e) {
      return true;
    }
  },

  setMonoAutoMarkPaid: async (value: boolean) => {
    const res = await authFetch('/api/secrets/mono_auto_mark_paid', {
      method: 'POST',
      body: JSON.stringify({ value: value ? 'true' : 'false' })
    });
    return await res.json();
  },

  getMonoInvoiceCaption: async () => {
    try {
      const res = await authFetch('/api/secrets/mono_invoice_caption');
      const data = await res.json();
      return data.value || '';
    } catch (e) {
      return '';
    }
  },

  setMonoInvoiceCaption: async (value: string) => {
    const res = await authFetch('/api/secrets/mono_invoice_caption', {
      method: 'POST',
      body: JSON.stringify({ value })
    });
    return await res.json();
  },

  createMonoInvoice: async (orderId: string, additionalAmount: number = 0) => {
    const res = await authFetch('/api/mono/acquiring/invoice', {
      method: 'POST',
      body: JSON.stringify({ orderId, additionalAmount })
    });
    const data = await res.json();
    if (data.success) {
      // Refresh orders to get the updated monoInvoiceUrl
      await appStore.getOrders();
    }
    return data;
  },

  updateOrderItemPrice: async (orderId: number, itemIndex: number, newPrice: number) => {
    const res = await authFetch(`/api/orders/${orderId}/items/${itemIndex}/price`, {
      method: 'PATCH',
      body: JSON.stringify({ unitPrice: newPrice })
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getOrders();
    }
    return data;
  },

  deleteOrderItem: async (orderId: number, itemIndex: number) => {
    const res = await authFetch(`/api/orders/${orderId}/items/${itemIndex}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getOrders();
      await appStore.getReservations();
    }
    return data;
  },

  addOrderItem: async (orderId: number, item: any) => {
    const res = await authFetch(`/api/orders/${orderId}/items`, {
      method: 'POST',
      body: JSON.stringify({ item })
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getOrders();
      await appStore.getReservations();
    }
    return data;
  },

  syncWooProducts: async (params: { maxPages: number, maxItems: number }) => {
    const res = await authFetch('/api/woo/sync/products', { 
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({ errors: ['Не вдалося розпарсити відповідь сервера'] }));
      throw new Error(errorData.errors?.[0] || `HTTP error! status: ${res.status}`);
    }
    const data = await res.json();
    return data;
  },

  syncWooOrders: async (params: any) => {
    const res = await authFetch('/api/woo/sync/orders', { 
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({ errors: ['Не вдалося розпарсити відповідь сервера'] }));
      throw new Error(errorData.errors?.[0] || `HTTP error! status: ${res.status}`);
    }
    const data = await res.json();
    // The backend now handles saving, so we just return the stats.
    return data;
  },

  fetchWooProduct: async (productId: string) => {
    try {
      const res = await fetch(`/api/woo/product/${productId}`, { // I need to add this endpoint to server.ts
        headers: { 'x-admin-token': appStore.getAdminToken() }
      });
      const data = await res.json();
      if (data.success) {
        appStore.importWooProduct(data.product);
        return data.product;
      }
    } catch (e) {
      console.error('Failed to fetch product', productId, e);
    }
    return null;
  },

  getMonoAccounts: async () => {
    const res = await authFetch('/api/mono/accounts');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch accounts');
    }
    return await res.json();
  },

  getMonoAccountId: async () => {
    const res = await authFetch('/api/secrets/monoAccountId');
    if (!res.ok) return null;
    const data = await res.json();
    return data.accountId;
  },

  saveMonoAccountId: async (accountId: string) => {
    const res = await authFetch('/api/secrets/monoAccountId', {
      method: 'POST',
      body: JSON.stringify({ accountId })
    });
    return await res.json();
  },

  syncMonobank: async (days: number = 31, accountId?: string) => {
    const res = await fetch('/api/mono/sync', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-admin-token': appStore.getAdminToken() 
      },
      body: JSON.stringify({ days, accountId })
    });
    
    if (res.status === 429) {
      const data = await res.json();
      return { success: false, errors: ['Rate Limit'], retryAfter: data.retryAfter };
    }

    const data = await res.json();
    if (data.success) {
      // Refresh transactions
      const txRes = await fetch('/api/bank-transactions'); // Use existing endpoint
      if (txRes.ok) {
        const txData = await txRes.json();
        if (txData.success) {
          state.bankTransactions = txData.transactions;
          save();
          notify();
        }
      }
    }
    return data;
  },

  getAdminToken: () => localStorage.getItem('admin_token') || '',
  setAdminToken: (token: string) => {
    if (token) {
      localStorage.setItem('admin_token', token);
    } else {
      localStorage.removeItem('admin_token');
    }
  },

  fetchMonoAcquiringPayments: async () => {
    const res = await fetch('/api/mono/acquiring/payments', {
      headers: { 'x-admin-token': appStore.getAdminToken() }
    });
    const data = await res.json();
    return data.payments || [];
  },

  getNPSettings: () => ({ ...state.npSettings }),
  updateNPSettings: (settings: Partial<NPSettings>) => {
    state.npSettings = { ...state.npSettings, ...settings };
    save();
    notify();
  },

  getNPCounterparties: async () => {
    const res = await appStore.callNP('Counterparty', 'getCounterparties', { CounterpartyProperty: 'Sender' });
    return res || [];
  },
  getNPContactPersons: async (senderRef: string) => {
    const res = await appStore.callNP('Counterparty', 'getCounterpartyContactPersons', { Ref: senderRef });
    return res || [];
  },

  checkNpApiKey: async () => {
    try {
      const token = appStore.getAdminToken();
      const headers: Record<string, string> = {};
      if (token) headers['x-admin-token'] = token;
      
      const res = await fetch('/api/np/settings', { headers });
      if (res.status === 401) return false;
      const data = await res.json();
      return data.hasApiKey;
    } catch {
      return false;
    }
  },

  callNP: async (modelName: string, calledMethod: string, methodProperties: any, forceSync: boolean = false) => {
    const token = appStore.getAdminToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['x-admin-token'] = token;

    const response = await fetch('/api/np/proxy', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        modelName,
        calledMethod,
        methodProperties,
        forceSync
      })
    });

    if (response.status === 401) {
      throw new Error('Unauthorized: Invalid Admin Token');
    }
    if (response.status === 403) {
      const errData = await response.json();
      throw new Error(errData.errors?.[0] || 'Forbidden: Method not allowed');
    }

    const data = await response.json();
    if (!data.success) {
      throw new Error(data.errors?.join(', ') || 'Помилка API Нова Пошта');
    }
    return data.data;
  },

  searchNPCities: async (query: string) => {
    if (query.length < 2) return [];
    const token = appStore.getAdminToken();
    const headers: Record<string, string> = {};
    if (token) headers['x-admin-token'] = token;

    const res = await fetch(`/api/np/cities?query=${encodeURIComponent(query)}`, { headers });
    if (!res.ok) throw new Error('Failed to fetch cities');
    return await res.json();
  },

  getNPCityByRef: async (ref: string) => {
    if (!ref) return null;
    try {
      const data = await appStore.callNP('Address', 'getCities', { Ref: ref });
      if (data && data.length > 0) {
        return data[0];
      }
    } catch (e) {
      console.error('Failed to get city by ref', e);
    }
    return null;
  },

  searchNPWarehouses: async (cityRef: string, type: string = 'all', query: string = '') => {
    if (!cityRef) return [];
    
    const cacheKey = `${cityRef}_${type}_${query}`;
    const cached = warehouseCache.get(cacheKey);
    const now = Date.now();
    
    if (cached && (now - cached.timestamp < 24 * 60 * 60 * 1000)) {
      return cached.data;
    }

    const token = appStore.getAdminToken();
    const headers: Record<string, string> = {};
    if (token) headers['x-admin-token'] = token;

    const res = await fetch(`/api/np/warehouses?cityRef=${cityRef}&type=${type}&query=${encodeURIComponent(query)}`, { headers });
    if (!res.ok) throw new Error('Failed to fetch warehouses');
    
    const data = await res.json();
    warehouseCache.set(cacheKey, { data, timestamp: now });
    return data;
  },

  searchNPStreets: async (cityRef: string, query: string) => {
    if (!cityRef || query.length < 2) return [];
    const token = appStore.getAdminToken();
    const headers: Record<string, string> = {};
    if (token) headers['x-admin-token'] = token;

    const res = await fetch(`/api/np/streets?cityRef=${cityRef}&query=${encodeURIComponent(query)}`, { headers });
    if (!res.ok) throw new Error('Failed to fetch streets');
    return await res.json();
  },

  ensureRecipientForOrder: async (orderId: number, orderData?: Order) => {
    const order = orderData || state.orders.find(o => o.id === orderId);
    if (!order) throw new Error('Замовлення не знайдено');
    
    if (order.recipientRef && order.contactRecipientRef) {
      return { recipientRef: order.recipientRef, contactRecipientRef: order.contactRecipientRef };
    }

    const phone = appStore.normalizePhone(order.customer.phone);
    const { FirstName, LastName } = appStore.splitFullName(order.customer.name);

    // Try to find existing recipient
    try {
      const existing = await appStore.callNP('Counterparty', 'getCounterparties', {
        CounterpartyProperty: 'Recipient',
        FindByString: phone
      });

      if (existing && existing.length > 0) {
        const recipientRef = existing[0].Ref;
        let contactRecipientRef = existing[0].ContactPerson?.data?.[0]?.Ref;

        if (!contactRecipientRef) {
          // Create contact person if missing
          const contactData = await appStore.callNP('ContactPerson', 'save', {
            CounterpartyRef: recipientRef,
            FirstName,
            LastName,
            Phone: phone
          });
          contactRecipientRef = contactData[0].Ref;
        }

        order.recipientRef = recipientRef;
        order.contactRecipientRef = contactRecipientRef;
        save();
        return { recipientRef, contactRecipientRef };
      }
    } catch (e) {
      console.warn('Failed to search for existing recipient, proceeding to create new one', e);
    }

    // Create new recipient
    const data = await appStore.callNP('Counterparty', 'save', {
      FirstName,
      MiddleName: "",
      LastName,
      Phone: phone,
      Email: "",
      CounterpartyType: "PrivatePerson",
      CounterpartyProperty: "Recipient"
    });

    const recipientRef = data[0].Ref;
    const contactRecipientRef = data[0].ContactPerson.data[0].Ref;

    order.recipientRef = recipientRef;
    order.contactRecipientRef = contactRecipientRef;
    save();

    return { recipientRef, contactRecipientRef };
  },

  normalizePhone: (phone: string): string => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('380')) return digits;
    if (digits.length === 10 && digits.startsWith('0')) return '38' + digits;
    if (digits.length === 9) return '380' + digits;
    throw new Error('Невірний формат телефону. Очікується український номер (380XXXXXXXXX).');
  },

  splitFullName: (fullName: string): { FirstName: string, LastName: string } => {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length === 0 || !parts[0]) return { FirstName: 'Невідомо', LastName: 'Невідомо' };
    if (parts.length === 1) return { FirstName: parts[0], LastName: parts[0] };
    return { FirstName: parts[0], LastName: parts[parts.length - 1] };
  },

  createNPOrder: async (orderId: number, orderData?: Order) => {
    const order = orderData || state.orders.find(o => o.id === orderId);
    if (!order) throw new Error('Замовлення не знайдено');
    
    // Guardrails
    if (order.trackingNumber) {
      throw new Error(`ТТН вже існує (${order.trackingNumber}). Спочатку очистіть її, якщо потрібно створити нову.`);
    }
    if (order.status !== 'На відправку') {
      throw new Error('Створення ТТН можливе лише у статусі "На відправку"');
    }
    if (!order.isAddressDelivery && (!order.npCityRef || !order.npWarehouseRef)) {
      throw new Error('Місто або відділення не обрано');
    }
    if (order.isAddressDelivery && (!order.npCityRef || !order.npStreetRef || !order.npHouse)) {
      throw new Error('Місто, вулиця або будинок не вказані для адресної доставки');
    }
    if (!order.customer.name || !order.customer.phone) {
      throw new Error('Дані отримувача (ім’я або телефон) відсутні');
    }
    /* 
    if (!appStore.canShip(orderId)) {
      throw new Error('Недостатньо товару на складі для відправлення');
    }
    */
    
    const settings = state.npSettings;
    if (!settings.senderRef || !settings.contactSenderRef || !settings.citySenderRef || !settings.warehouseSenderRef) {
      throw new Error('Налаштування Нової Пошти неповні. Будь ласка, заповніть їх у Налаштуваннях.');
    }

    const phone = appStore.normalizePhone(order.customer.phone);
    const { recipientRef, contactRecipientRef } = await appStore.ensureRecipientForOrder(order.id, order);

    const totalWeight = 1; // Default
    const itemsTotalAmount = order.items.reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
    const declaredCost = settings.defaults.declaredCostMode === 'fixed' 
      ? (settings.defaults.declaredCostFixed || itemsTotalAmount) 
      : itemsTotalAmount;

    let description = `Замовлення #${order.id}`;
    if (settings.defaults.descriptionMode === 'name_qty') {
      description = order.items.map(i => `${i.name} (${i.qty} шт)`).join(', ');
    } else if (settings.defaults.descriptionMode === 'sku_qty') {
      description = order.items.map(i => `${i.sku} (${i.qty} шт)`).join(', ');
    } else if (settings.defaults.descriptionMode === 'fixed' && settings.defaults.descriptionFixed) {
      description = settings.defaults.descriptionFixed;
    } else if (settings.defaults.descriptionMode === 'template' && settings.defaults.descriptionTemplate) {
      description = settings.defaults.descriptionTemplate
        .replace(/\{\{orderNumber\}\}/g, order.id.toString())
        .replace(/\{\{itemsSummary\}\}/g, order.items.map(i => `${i.name} (${i.qty} шт)`).join(', '));
    }
    // Limit description length if needed by NP
    if (description.length > 200) description = description.substring(0, 197) + '...';

    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    const dateTime = `${dd}.${mm}.${yyyy}`;

    const methodProperties: any = {
      NewAddress: "1",
      PayerType: settings.defaults.deliveryPayerType,
      PaymentMethod: settings.defaults.paymentMethod,
      DateTime: dateTime,
      CargoType: settings.defaults.cargoType,
      VolumeGeneral: "0.01",
      Weight: totalWeight.toString(),
      ServiceType: order.isAddressDelivery ? "WarehouseDoors" : "WarehouseWarehouse",
      SeatsAmount: settings.defaults.seatsAmount.toString(),
      Description: description,
      Cost: declaredCost.toString(),
      CitySender: settings.citySenderRef,
      Sender: settings.senderRef,
      SenderAddress: settings.warehouseSenderRef,
      ContactSender: settings.contactSenderRef,
      SendersPhone: settings.senderPhone,
      CityRecipient: order.npCityRef,
      Recipient: recipientRef,
      RecipientAddress: order.isAddressDelivery ? "" : order.npWarehouseRef,
      ContactRecipient: contactRecipientRef,
      RecipientsPhone: phone,
    };

    if (settings.defaults.additionalInfoMode === 'sku_size') {
      methodProperties.AdditionalInformation = order.items.map(i => {
        const size = i.meta?.find(m => m.key === 'pa_size')?.value || '';
        return `${i.sku} ${size}`.trim();
      }).join(', ');
    } else if (settings.defaults.additionalInfoMode === 'name_size') {
      methodProperties.AdditionalInformation = order.items.map(i => {
        const size = i.meta?.find(m => m.key === 'pa_size')?.value || '';
        return `${i.name} ${size}`.trim();
      }).join(', ');
    }

    if (order.isAddressDelivery) {
      methodProperties.RecipientAddressName = order.npStreetName;
      methodProperties.RecipientHouse = order.npHouse;
      methodProperties.RecipientFlat = order.npFlat || "";
    }

    if (settings.defaults.backwardDeliveryEnabled) {
      // Calculate paid amount
      const linkedPayments = state.bankTransactions.filter(t => t.linkedOrderId === order.id);
      const paidTotal = linkedPayments.reduce((sum, t) => sum + (t.amount || 0), 0);
      
      const totalOrderAmount = order.items.reduce((sum, item) => sum + (item.qty * item.unitPrice), 0);
      const codAmount = Math.max(0, totalOrderAmount - paidTotal);

      if (codAmount > 0) {
        if (settings.defaults.controlPayment) {
          methodProperties.AfterpaymentOnGoodsCost = codAmount.toString();
        } else if (order.paymentMethod === 'cod') {
          methodProperties.BackwardDeliveryData = [
            {
              PayerType: settings.defaults.backwardDeliveryPayerType,
              CargoType: "Money",
              RedeliveryString: codAmount.toString()
            }
          ];
        }
      }
    }

    if (settings.defaults.additionalInfoMode === 'sku_size') {
      const info = order.items.map(item => {
        const product = state.products.find(p => p.id === item.productId);
        const sku = item.variantSku || item.productSku || product?.sku || item.sku;
        const size = item.meta?.find(m => m.key === 'pa_size' || m.key === 'size')?.value || '';
        return size ? `${sku} [${size}]` : sku;
      }).join(', ');
      methodProperties.AdditionalInformation = info.substring(0, 100);
    } else if (settings.defaults.additionalInfoMode === 'name_size') {
      const info = order.items.map(item => {
        const size = item.meta?.find(m => m.key === 'pa_size' || m.key === 'size')?.value || '';
        return size ? `${item.name} [${size}]` : item.name;
      }).join(', ');
      methodProperties.AdditionalInformation = info.substring(0, 100);
    }

    // TODO: manualProcessingEnabled and packagingEnabled are not standard fields in InternetDocument/save.
    // Usually they are handled via OptionsSeat or specific CargoTypes. We will skip them for now.

    const res = await authFetch('/api/np/create-ttn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, methodProperties })
    });
    
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.errors?.[0] || 'Failed to create TTN');
    }
    
    const data = await res.json();
    const ttn = data.ttn;
    const ref = data.ref;
    
    order.trackingNumber = ttn;
    order.ttnRef = ref;
    order.ttnSource = 'auto';
    order.delivery = {
        ...(order.delivery || {}),
        ttnNumber: ttn,
        ttnRef: ref,
        ttnData: data.data[0]
    };
    save();
    return ttn;
  },

  attachManualTTN: async (orderId: number, ttn: string) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) throw new Error('Замовлення не знайдено');
    if (order.trackingNumber) throw new Error('Замовлення вже має ТТН');

    order.trackingNumber = ttn;
    order.ttnSource = 'manual';
    save();
    
    // Immediately sync status
    await appStore.syncNPStatus(orderId, true); // force sync
    return true;
  },

  clearTTN: (orderId: number) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return;
    
    const config = state.statusConfigs.find(c => c.name === order.status);
    if (config?.isFinal) {
      throw new Error('Неможливо очистити ТТН у фінальному статусі');
    }

    order.trackingNumber = undefined;
    order.ttnRef = undefined;
    order.ttnSource = undefined;
    order.deliveryStatus = undefined;
    order.deliveryStatusLastChecked = undefined;
    order.lastNpStatus = undefined;
    order.lastNpStatusAt = undefined;
    save();
  },

  syncNPStatus: async (orderId: number, force: boolean = false) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order || !order.trackingNumber) return;

    // Throttling: 10 minutes
    if (!force && order.lastNpStatusAt) {
      const lastSync = new Date(order.lastNpStatusAt).getTime();
      const now = Date.now();
      const diffMin = (now - lastSync) / (1000 * 60);
      if (diffMin < 10) {
        throw new Error(`Статус уже оновлювався ${Math.round(diffMin)} хв тому. Спробуйте пізніше.`);
      }
    }

    const data = await appStore.callNP('TrackingDocument', 'getStatusDocuments', {
      Documents: [{ DocumentNumber: order.trackingNumber, Phone: order.customer.phone.replace(/\D/g, '') }]
    }, force);

    if (data && data[0]) {
      const status = data[0].Status;
      order.deliveryStatus = status;
      order.lastNpStatus = status;
      order.deliveryStatusLastChecked = new Date().toISOString();
      order.lastNpStatusAt = new Date().toISOString();
      save();
    }
  },

  removeStatusConfig: (name: OrderStatus) => {
    if (appStore.isStatusUsed(name)) {
      return { success: false, message: 'Неможливо видалити статус, який використовується в замовленнях' };
    }
    state.statusConfigs = state.statusConfigs.filter(c => c.name !== name);
    save();
    return { success: true };
  },

  addStatusConfig: (name: OrderStatus, isFinal: boolean = false) => {
    if (state.statusConfigs.some(c => c.name === name)) {
      return { success: false, message: 'Цей статус вже налаштований' };
    }
    state.statusConfigs.push({ name, isFinal });
    save();
    return { success: true };
  },

  // Products
  createProduct: (productDraft: Omit<Product, 'id'>) => {
    if (state.products.some(p => p.barcode === productDraft.barcode)) {
      return { success: false, message: `Товар з штрихкодом ${productDraft.barcode} вже існує` };
    }
    const newProduct: Product = {
      ...productDraft,
      id: Math.random().toString(36).substr(2, 9),
    };
    state.products.push(newProduct);
    save();
    return { success: true, product: newProduct };
  },

  updateProduct: (id: string, updates: Partial<Product>) => {
    const product = state.products.find(p => p.id === id);
    if (!product) return { success: false, message: 'Товар не знайдено' };

    if (updates.barcode && updates.barcode !== product.barcode) {
      if (state.products.some(p => p.barcode === updates.barcode && p.id !== id)) {
        return { success: false, message: `Товар з штрихкодом ${updates.barcode} вже існує` };
      }
    }

    Object.assign(product, updates);
    save();
    return { success: true };
  },

  // Inventory
  getInventoryDocs: () => [...state.inventoryDocs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  getInventoryDocById: (id: string) => state.inventoryDocs.find(d => d.id === id),
  
  getStockMovements: () => [...state.stockMovements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),

  createInventoryDoc: () => {
    const newId = Math.random().toString(36).substr(2, 9).toUpperCase();
    const lines: InventoryLine[] = state.products.map(p => ({
      productId: p.id,
      sku: p.sku,
      barcode: p.barcode,
      name: p.name,
      qtyBook: p.inStockQty,
      qtyScanned: 0
    }));

    const newDoc: InventoryDoc = {
      id: newId,
      createdAt: new Date().toISOString(),
      status: 'draft',
      lines
    };

    state.inventoryDocs.push(newDoc);
    save();
    return newId;
  },

  fillInventoryDefaults: (inventoryId: string) => {
    const doc = state.inventoryDocs.find(d => d.id === inventoryId);
    if (!doc || doc.status !== 'draft') return;

    const existingProductIds = new Set(doc.lines.map(l => l.productId));
    const newLines: InventoryLine[] = [...doc.lines];

    state.products.forEach(p => {
      if (!existingProductIds.has(p.id)) {
        newLines.push({
          productId: p.id,
          sku: p.sku,
          barcode: p.barcode,
          name: p.name,
          qtyBook: p.inStockQty,
          qtyScanned: 0
        });
      }
    });

    doc.lines = newLines;
    save();
  },

  scanBarcode: (inventoryId: string, barcode: string) => {
    const doc = state.inventoryDocs.find(d => d.id === inventoryId);
    if (!doc) return { success: false, message: 'Документ не знайдено' };
    if (doc.status !== 'draft') return { success: false, message: 'Документ вже проведено' };

    // Check for duplicate barcodes in products (legacy data check)
    const matchingProducts = state.products.filter(p => p.barcode === barcode);
    if (matchingProducts.length > 1) {
      return { success: false, message: 'Штрихкод дублюється у товарах' };
    }

    const line = doc.lines.find(l => l.barcode === barcode);
    if (!line) return { success: false, message: 'Штрихкод не знайдено' };

    line.qtyScanned += 1;
    save();
    return { success: true, name: line.name };
  },

  updateInventoryLineQty: (inventoryId: string, productId: string, qty: number) => {
    const doc = state.inventoryDocs.find(d => d.id === inventoryId);
    if (!doc || doc.status !== 'draft') return;

    const line = doc.lines.find(l => l.productId === productId);
    if (line) {
      line.qtyScanned = qty;
      save();
    }
  },

  postInventoryDoc: async (inventoryId: string) => {
    const res = await authFetch(`/api/inventory/${inventoryId}/post`, {
      method: 'POST'
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getInventoryDocs();
      await appStore.getProducts();
    }
    return data;
  },

  getLinkedDocuments: async (orderId: number) => {
    const res = await authFetch(`/api/orders/${orderId}/linked-documents`);
    const data = await res.json();
    return data.documents || [];
  },

  // Materials
  getMaterials: async () => {
    const res = await authFetch('/api/materials');
    const data = await res.json();
    if (data.success) {
      state.materials = data.materials;
      notify();
    }
    return state.materials;
  },

  createMaterial: async (material: Omit<Material, 'id' | 'stock'>) => {
    const res = await authFetch('/api/materials', {
      method: 'POST',
      body: JSON.stringify(material)
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getMaterials();
    }
    return data;
  },

  // Material Receipts
  getMaterialReceipts: async () => {
    const res = await authFetch('/api/material-receipts');
    const data = await res.json();
    if (data.success) {
      state.materialReceipts = data.receipts;
      notify();
    }
    return state.materialReceipts;
  },

  createMaterialReceipt: async (receipt: Omit<MaterialReceipt, 'id' | 'createdAt' | 'status'>) => {
    const res = await authFetch('/api/material-receipts', {
      method: 'POST',
      body: JSON.stringify(receipt)
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getMaterialReceipts();
    }
    return data;
  },

  postMaterialReceipt: async (id: string) => {
    const res = await authFetch(`/api/material-receipts/${id}/post`, {
      method: 'POST'
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getMaterialReceipts();
      await appStore.getMaterials();
    }
    return data;
  },

  // Production
  getProductionOrders: async () => {
    const res = await authFetch('/api/production-orders');
    const data = await res.json();
    if (data.success) {
      state.productionOrders = data.orders;
      notify();
    }
    return state.productionOrders;
  },

  getProductionOrderById: (id: string) => state.productionOrders.find(p => p.id === id),
  getProductionByOrder: (orderId: number) => state.productionOrders.find(p => p.orderId === orderId),
  getWorkers: () => [...state.workers],

  createProductionOrdersFromOrder: async (orderId: number) => {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return { success: false, message: 'Замовлення не знайдено' };

    const deadline = order.shipmentDate || new Date(new Date(order.createdAt).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const results = [];
    for (const item of order.items) {
      const product = state.products.find(p => p.id === item.productId);
      const variation = product?.variationsData?.find(v => v.id === item.variationId || v.sku === item.sku);
      const specification = variation?.bom || [];

      const newProd = {
        orderId,
        productId: item.productId,
        variationId: item.variationId,
        qty: item.qty,
        specification,
        startDate: new Date().toISOString(),
        endDate: deadline,
        notes: `Замовлення #${orderId}`
      };

      const res = await authFetch('/api/production-orders', {
        method: 'POST',
        body: JSON.stringify(newProd)
      });
      results.push(await res.json());
    }

    await appStore.getProductionOrders();
    return { success: true, results };
  },

  setProductionStatus: async (prodId: string, status: ProductionStatus) => {
    const res = await authFetch(`/api/production-orders/${prodId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getProductionOrders();
      await appStore.getProducts();
      await appStore.getMaterials();
    }
    return data;
  },

  bulkSetProductionStatus: async (ids: string[], status: ProductionStatus) => {
    const res = await authFetch('/api/production-orders/bulk-status', {
      method: 'POST',
      body: JSON.stringify({ ids, status })
    });
    const data = await res.json();
    if (data.success) {
      await appStore.getProductionOrders();
      await appStore.getProducts();
      await appStore.getMaterials();
    }
    return data;
  },

  assignProduction: (prodId: string, workerId: string | null) => {
    const prod = state.productionOrders.find(p => p.id === prodId);
    if (prod) {
      prod.assigneeId = workerId;
      save();
    }
  },

  updateOrderShipmentDate: async (orderId: number, shipmentDate: string) => {
    const res = await authFetch(`/api/orders/${orderId}/shipment-date`, {
      method: 'PATCH',
      body: JSON.stringify({ shipmentDate })
    });
    const data = await res.json();
    if (data.success) {
      const order = state.orders.find(o => o.id === orderId);
      if (order) {
        order.shipmentDate = shipmentDate;
        notify();
      }
    }
    return data;
  }
};
