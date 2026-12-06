export type MenuCategory =
  | 'Burgers & Rolls'
  | 'Chicken Mains'
  | 'Beef & Steaks'
  | 'Seafood Mains'
  | 'Pasta & Risotto'
  | 'Appetizers & Shareables'
  | 'Soups & Salads'
  | 'Sandwiches'
  | 'Kids & Classics'
  | 'Desserts'
  | 'Fresh Juices & Coffee'
  | 'Beverages';

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: MenuCategory;
  imageUrl: string;
  isHighlight?: boolean;
}

export interface CartItem {
  item: MenuItem;
  quantity: number;
}

export type OrderType = 'delivery' | 'takeaway' | 'dine-in';

export type OrderStatus = 'new' | 'preparing' | 'completed' | 'cancelled';

export type PaymentMethod = 'cash' | 'pos_card' | 'instapay_direct';

export type PaymentStatus = 'collect_on_arrival' | 'paid_to_shop';

export interface OrderReceipt {
  orderNumber: string;
  orderType: OrderType;
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentNote?: string;
  handoverPin?: string;
  cancelToken?: string;
  cancelledBy?: 'customer' | 'admin';
  humanVerified?: boolean;
  priorCompletedCount?: number;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  notes?: string;
  locationLat?: number;
  locationLng?: number;
  mapsUrl?: string;
  items: { id: string; name: string; price: number; quantity: number }[];
  subtotal: number;
  createdAt: string;
}

export interface OrderChallengeResponse {
  challengeToken: string;
  verificationCode: string;
  expiresInSeconds: number;
}

export interface NewMenuItemInput {
  name: string;
  description: string;
  price: number | string;
  category: MenuCategory;
  imageUrl: string;
  isHighlight?: boolean;
}

export interface Offer {
  id: string;
  title: string;
  description: string;
  originalPrice: number;
  offerPrice: number;
  imageUrl: string;
  category: MenuCategory | 'Special Offers';
  linkedMenuItemId?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NewOfferInput {
  title: string;
  description: string;
  originalPrice: number | string;
  offerPrice: number | string;
  imageUrl: string;
  category: MenuCategory | 'Special Offers';
  linkedMenuItemId?: string;
  isActive?: boolean;
}
