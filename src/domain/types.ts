export type OrderStatus = 
  | 'Нове' 
  | 'В роботі' 
  | 'На відправку' 
  | 'Відправлено' 
  | 'Завершено' 
  | 'Скасовано';

export type ReservationStatus = 'active' | 'released' | 'consumed' | 'active_partial';

export interface ProductVariation {
  id: string;
  name: string;
  sku: string;
  price?: number;
  stock?: number;
  bom?: BOMItem[];
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  price: number;
  photoUrl: string;
  inStockQty: number;
  crmEdited?: boolean;
  lastWooSyncAt?: string;
  date_modified?: string;
  images?: { src: string }[];
  variations?: any[];
  variationsData?: ProductVariation[];
}

export interface OrderItem {
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  qty: number;
  unitPrice: number;
  photoUrl?: string;
  variationId?: string;
  meta?: { key: string; value: any }[];
  productSku?: string;
  variantSku?: string;
}

export interface OrderCustomer {
  name: string;
  phone: string;
  email: string;
  city: string;
}

export interface Customer {
  id: string;
  fullName: string;
  phone?: string;
  email?: string;
  instagram?: string;
  city?: string;
  notes?: string;
  createdAt: string;
  ordersCount?: number;
  totalSpent?: number;
  lastOrderAt?: string;
  npWarehouseName?: string;
  npWarehouseRef?: string;
  npCityName?: string;
  npCityRef?: string;
}

export interface StatusConfig {
  name: OrderStatus;
  isFinal: boolean;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  timestamp: string;
  actor: string;
}

export interface Order {
  id: number;
  number?: string;
  source: string;
  createdAt: string;
  status: OrderStatus;
  customer: OrderCustomer;
  customerId?: string;
  paymentMethod: string;
  paymentMethodTitle: string;
  items: OrderItem[];
  // Logistics
  delivery?: {
    cityRef?: string;
    cityName?: string;
    warehouseRef?: string;
    warehouseName?: string;
    streetRef?: string;
    streetName?: string;
    house?: string;
    flat?: string;
    isAddressDelivery?: boolean;
    deliveryType?: string;
    ttnNumber?: string;
    ttnRef?: string;
    ttnData?: any;
  };
  npCityRef?: string;
  npCityName?: string;
  npWarehouseRef?: string;
  npWarehouseName?: string;
  trackingNumber?: string;
  ttnRef?: string;
  ttnSource?: 'auto' | 'manual';
  deliveryStatus?: string;
  deliveryStatusLastChecked?: string;
  lastNpStatus?: string;
  lastNpStatusAt?: string;
  recipientRef?: string;
  contactRecipientRef?: string;
  // Address Delivery
  isAddressDelivery?: boolean;
  npStreetRef?: string;
  npStreetName?: string;
  npHouse?: string;
  npFlat?: string;
  // History
  statusHistory: StatusHistoryEntry[];
  crmEdited?: boolean;
  crmLocked?: boolean;
  crmStatus?: string;
  wooStatus?: string;
  lastWooSyncAt?: string;
  crmCustomerPhone?: string;
  crmCustomerName?: string;
  paymentIds?: string[];
  shipmentDate?: string;
}

export interface Reservation {
  id: string;
  orderId: number;
  productId: string;
  sku: string;
  barcode: string;
  qtyReserved: number;
  createdAt: string;
  status: ReservationStatus;
}

export interface BankTransaction {
  id: string;
  source?: "mono_fop" | "mono_acquiring" | "manual";
  account?: string | null;
  time?: number; // unix
  occurredAt: string; // ISO
  amount: number;
  currency: "UAH";
  description: string | null;
  counterpartyName?: string | null;
  counterpartyIban?: string | null;
  mcc?: number | null;
  raw?: any;
  linkedOrderId: number | string | null;
  linkedAt?: number | null;
  linkNote?: string | null;
  // Legacy fields compatibility
  provider?: "Monobank";
  payerName?: string | null;
  externalRef?: string | null;
}

export interface MonoInvoice {
  invoiceId: string;
  orderId?: string | number | null;
  status: string;
  amount: number;
  ccy: number; // 980 = UAH
  createdDate: string;
  modifiedDate: string;
  reference?: string;
  raw?: any;
  linkedPaymentId?: string | null;
}

export interface InventoryLine {
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  qtyBook: number;
  qtyScanned: number;
}

export interface InventoryDoc {
  id: string;
  createdAt: string;
  status: 'draft' | 'posted';
  note?: string;
  lines: InventoryLine[];
}

export interface StockMovement {
  id: string;
  createdAt: string;
  sourceType: 'inventory' | 'shipment' | 'manual' | 'production' | 'sale' | 'return' | 'receipt' | 'write-off' | 'other';
  sourceId: string;
  productId: string;
  sku: string;
  barcode: string;
  qtyDelta: number;
  qtyBefore: number;
  qtyAfter: number;
  note?: string;
}

export interface LinkedDocument {
  id: string;
  type: 'payment' | 'ttn' | 'sale' | 'return' | 'receipt' | 'write-off' | 'production';
  number: string;
  date: string;
  amount?: number;
  status?: string;
  url?: string;
}

export interface NPSettings {
  senderRef: string;
  senderName?: string;
  senderEdrpouOrIpn?: string;
  contactSenderRef: string;
  contactSenderName?: string;
  senderPhone: string;
  citySenderRef: string;
  citySenderName?: string;
  warehouseSenderRef: string;
  warehouseSenderName?: string;
  sendFromAddress?: boolean;
  defaults: {
    cargoType: string;
    deliveryPayerType: 'Sender' | 'Recipient' | 'ThirdPerson';
    paymentMethod: 'Cash' | 'NonCash';
    backwardDeliveryEnabled: boolean;
    backwardDeliveryPayerType: 'Sender' | 'Recipient';
    controlPayment: boolean;
    seatsAmount: number;
    declaredCostMode: 'items_total' | 'fixed';
    declaredCostFixed: number | null;
    descriptionMode: 'name_qty' | 'sku_qty' | 'fixed' | 'template';
    descriptionFixed: string | null;
    descriptionTemplate?: string;
    additionalInfoMode: 'none' | 'sku_size' | 'name_size';
    manualProcessingEnabled: boolean;
    packagingEnabled: boolean;
  };
}

export interface Material {
  id: string;
  name: string;
  sku: string;
  stock: number;
  supplier?: string;
}

export interface MaterialReceiptItem {
  materialId: string;
  qty: number;
  cost: number;
}

export interface MaterialReceipt {
  id: string;
  createdAt: string;
  supplier?: string;
  status: 'draft' | 'posted';
  items: MaterialReceiptItem[];
}

export interface BOMItem {
  materialId: string;
  quantity: number;
}

export type ProductionStatus = 'Нове' | 'В роботі' | 'Вироблено' | 'Скасовано';

export interface ProductionOrder {
  id: string;
  orderId: number;
  status: ProductionStatus;
  createdAt: string;
  updatedAt: string;
  startDate?: string;
  endDate?: string;
  productId: string;
  variationId?: string;
  qty: number;
  specification?: BOMItem[];
  assigneeId?: string | null;
  notes?: string;
}

export interface Worker {
  id: string;
  name: string;
  role: 'майстер' | 'контроль' | 'логістика';
}

export type UserRole = 'admin' | 'production';

export interface AppUser {
  id: string;
  name: string;
  role: UserRole;
}

export type Notification = {
  id: string;
  type: 'order' | 'product' | 'payment' | 'info';
  title: string;
  message?: string;
  entityId?: string | number;
  createdAt: number;
  read: boolean;
};
