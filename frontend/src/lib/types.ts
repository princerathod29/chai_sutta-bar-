export interface TableInfo {
  id: string;
  tableNumber: number;
  floor: string;
  isActive: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  /** Stored in paise (e.g. 4000 = ₹40) */
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderItemPayload {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderPayload {
  id: string;
  tableNumber: number;
  floor: string;
  totalAmount: number;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';
  orderStatus: 'RECEIVED' | 'SERVED';
  createdAt: string;
  items: OrderItemPayload[];
}

export interface CheckoutResponse {
  order: OrderPayload;
  payment: {
    paymentMode: 'MOCK' | 'RAZORPAY';
    gatewayOrderId: string;
    razorpayKeyId?: string;
  };
}

export interface PaymentConfirmationResponse {
  status: 'PAID' | 'FAILED';
  alreadyPaid?: boolean;
  order?: OrderPayload;
  error?: string;
}
