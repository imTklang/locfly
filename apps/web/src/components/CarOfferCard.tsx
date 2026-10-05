import { ExternalLink, Heart, LineChart } from 'lucide-react';
import { motion } from 'framer-motion';
import { brl, CATEGORY_LABELS, PROVIDER_LABELS } from '../lib/format';
import { totalFor } from '../lib/offers';
import type { Offer } from '../lib/schemas';

const PROVIDER_COLORS: Record<string, string> = {
  MOVIDA: 'bg-blue-500/25 text-blue-200',
  UNIDAS: 'bg-orange-500/25 text-orange-200',
  FOCO: 'bg-purple-500/25 text-purple-200',
  LOCALIZA: 'bg-green-500/25 text-green-200',
};

interface Props {
  offer: Offer;
  /** null oculta o total (favoritos não têm período) */
  days: number | null;
  /** texto auxiliar (ex.: "Preço de há 2 h") */
  note?: string;
  isBookmarked?: boolean;
  isBest?: boolean;
  onBookmark?: (offer: Offer) => void;
  onHistory?: (offer: Offer) => void;
}

export function CarOfferCard({ offer, days, note, isBookmarked = false, isBest = false, onBookmark, onHistory }: Props) {
  const provider = PROVIDER_LABELS[offer.provider] ?? offer.provider;
  const estimated = offer.source === 'ESTIMATED';

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      aria-label={`${offer.model}, ${provider}, ${brl(offer.price)} por dia`}
      className={`group relative overflow-hidden rounded-2xl border bg-white/5 transition-all hover:border-white/25 ${isBest ? 'border-[#0070F3]/60 shadow-[0_0_30px_-10px_#0070F3]' : 'border-white/10'}`}
    >
      <div className="relative h-44 overflow-hidden bg-gradient-to-b from-white/[0.07] to-[#111]">
        {offer.imageUrl ? (
          <img src={offer.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain p-3 transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div aria-hidden className="flex h-full w-full items-center justify-center text-4xl opacity-30">🚗</div>
        )}

        <span className={`absolute bottom-3 left-3 rounded-full px-2.5 py-0.5 text-xs font-semibold ${PROVIDER_COLORS[offer.provider] ?? 'bg-white/20 text-white'}`}>{provider}</span>
        {isBest && <span className="absolute left-3 top-3 rounded-full bg-[#0060D9] px-2.5 py-0.5 text-xs font-semibold text-white">Menor preço</span>}
        {estimated && <span className="absolute bottom-3 right-3 rounded-full bg-amber-500/90 px-2.5 py-0.5 text-xs font-semibold text-black" title="Valor de referência, não é uma cotação real">Estimada</span>}

        {onBookmark && (
          <button
            onClick={() => onBookmark(offer)}
            aria-pressed={isBookmarked}
            aria-label={isBookmarked ? `Remover ${offer.model} dos favoritos` : `Favoritar ${offer.model}`}
            className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-sm transition-all ${isBookmarked ? 'bg-red-500 text-white' : 'bg-black/50 text-white/80 hover:text-white'}`}
          >
            <Heart className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} aria-hidden />
          </button>
        )}
      </div>

      <div className="p-4">
        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-semibold leading-snug">{offer.model}</h3>
            <p className="text-xs text-white/70">{CATEGORY_LABELS[offer.category] ?? offer.category}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-lg font-bold text-[#4da3ff]">{brl(offer.price)}</p>
            <p className="text-xs text-white/70">por dia</p>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap gap-2 text-xs text-white/75">
          {offer.transmission && <span className="rounded-full border border-white/15 px-2 py-0.5">{offer.transmission}</span>}
          {offer.hasAC && <span className="rounded-full border border-white/15 px-2 py-0.5">Ar-cond.</span>}
          {offer.seats && <span className="rounded-full border border-white/15 px-2 py-0.5">{offer.seats} lugares</span>}
        </div>

        {offer.prepaidPrice !== null && (
          <p className="mb-3 rounded-lg bg-green-500/10 px-3 py-1.5 text-xs text-green-200">
            Pagando antecipado: <strong>{brl(offer.prepaidPrice)}</strong> por dia
          </p>
        )}

        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-white/75">
            {days !== null ? <>Total ({days} dia{days > 1 ? 's' : ''}): <span className="font-semibold text-white">{brl(totalFor(offer, days))}</span></> : note}
          </p>
          <div className="flex items-center gap-2">
            {onHistory && (
              <button onClick={() => onHistory(offer)} aria-label={`Ver histórico de preço de ${offer.model}`} className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-white/80 transition-colors hover:bg-white/10 hover:text-white">
                <LineChart className="h-4 w-4" aria-hidden />
              </button>
            )}
            <a
              href={offer.deepLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Reservar ${offer.model} na ${provider} (abre em nova aba)`}
              className="flex items-center gap-1.5 rounded-xl bg-[#0060D9] px-4 py-2 text-xs font-semibold transition-colors hover:bg-[#0052B8]"
            >
              Reservar <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
