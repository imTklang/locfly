// Fonte única de providers e categorias (o enum do Prisma deve ser um superconjunto — ver apps/api/src/db.ts)
export const PROVIDERS = ['LOCALIZA', 'MOVIDA', 'UNIDAS', 'FOCO', 'OTHER'] as const;
export const CATEGORIES = ['ECONOMICO', 'INTERMEDIARIO', 'SUV', 'LUXO', 'VAN'] as const;
export type Provider = (typeof PROVIDERS)[number];
export type Category = (typeof CATEGORIES)[number];

export interface SearchParams {
  location: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface CarOfferDTO {
  id?: string;
  provider: Provider;
  model: string;
  category: Category;
  price: number;
  transmission: string;
  hasAC: boolean;
  seats: number;
  deepLink: string;
  imageUrl?: string;
  /** diária pré-paga (desconto cartão/pix), quando a locadora oferece */
  prepaidPrice?: number;
  /** `live` = cotação real; `estimated` = referência/inferido */
  source?: 'live' | 'estimated';
}

export interface UserDTO {
  id: string;
  email: string;
  name?: string | null;
  createdAt: string;
}

export interface PriceAlertDTO {
  id: string;
  userId: string;
  location: string;
  targetPrice: number;
  carCategory?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface BookmarkDTO {
  id: string;
  userId: string;
  carOfferId: string;
  carOffer?: CarOfferDTO;
  createdAt: string;
}

export interface ApiResponse<T> {
  data: T;
  error?: string;
}

export interface SearchResponse {
  offers: CarOfferDTO[];
  providers: Provider[];
  cachedAt?: string;
}

export * from './locations';
