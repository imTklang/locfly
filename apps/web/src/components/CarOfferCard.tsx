import { ArrowUpRight, Heart, LineChart } from 'lucide-react';
import { motion } from 'framer-motion';
import { brl, CATEGORY_LABELS, PROVIDER_LABELS } from '../lib/format';
import { totalFor } from '../lib/offers';
import type { Offer } from '../lib/schemas';

/** Ponto de cor que identifica a locadora (só um acento; o resto do cartão segue a identidade do LocFly). */
const PROVIDER_DOT: Record<string, string> = { LOCALIZA: '#2e8b57', MOVIDA: '#2f6fdb', UNIDAS: '#e58a00', FOCO: '#8a4fd3' };

interface Props {
  offer: Offer;
  /** null oculta o total (favoritos não têm período) */
  days: number | null;
  /** texto auxiliar (ex.: "Consultado há 2 h") */
  note?: string;
  isBookmarked?: boolean;
  isBest?: boolean;
  onBookmark?: (offer: Offer) => void;
  onHistory?: (offer: Offer) => void;
}

export function CarOfferCard({ offer, days, note, isBookmarked = false, isBest = false, onBookmark, onHistory }: Props) {
  const provider = PROVIDER_LABELS[offer.provider] ?? offer.provider;
  const estimated = offer.source === 'ESTIMATED';
  const specs = [CATEGORY_LABELS[offer.category] ?? offer.category, offer.transmission, offer.hasAC ? 'Ar-cond.' : null, offer.seats ? `${offer.seats} lugares` : null].filter(Boolean);

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      aria-label={`${offer.model}, ${provider}, ${brl(offer.price)} por dia`}
      className={`group flex flex-col overflow-hidden rounded-(--radius-card) border bg-surface transition-shadow hover:shadow-card ${isBest ? 'border-ink' : 'border-line'}`}
    >
      <div className="relative aspect-[16/10] bg-sand">
        {offer.imageUrl ? (
          <img src={offer.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain p-5 transition-transform duration-300 group-hover:scale-[1.03]" />
        ) : (
          <div aria-hidden className="flex h-full w-full items-center justify-center font-display text-5xl font-bold text-sand-2">{provider[0]}</div>
        )}
        {isBest && <span className="tag absolute left-3 top-3 bg-signal text-ink">Menor preço</span>}
        {estimated && <span title="Valor de referência, não é uma cotação real" className="tag absolute bottom-3 left-3 bg-warn-soft text-warn">Estimada</span>}
        {onBookmark && (
          <button
            onClick={() => onBookmark(offer)}
            aria-pressed={isBookmarked}
            aria-label={isBookmarked ? `Remover ${offer.model} dos favoritos` : `Favoritar ${offer.model}`}
            className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${isBookmarked ? 'border-ink bg-ink text-paper' : 'border-line bg-surface text-ink hover:bg-sand'}`}
          >
            <Heart className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} aria-hidden />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-2">
          <span className="h-2 w-2 rounded-full" style={{ background: PROVIDER_DOT[offer.provider] ?? 'var(--color-muted)' }} aria-hidden />
          {provider}
        </p>
        <h3 className="mt-1.5 text-[19px] font-bold leading-snug">{offer.model}</h3>
        <p className="mt-1 text-sm text-muted">{specs.join(' · ')}</p>

        {offer.prepaidPrice !== null && (
          <p className="mt-3 rounded-lg bg-signal-soft px-3 py-1.5 text-[13px] text-ink">
            Pagando antecipado: <strong>{brl(offer.prepaidPrice)}</strong> por dia
          </p>
        )}

        {/* linha pontilhada, como a picote de um bilhete */}
        <div className="mt-auto pt-5">
          <div className="border-t border-dashed border-line-strong pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="tnum whitespace-nowrap font-display text-[28px] font-bold leading-none">
                {brl(offer.price)} <span className="font-sans text-sm font-medium text-muted">/dia</span>
              </p>
              <p className="mt-2 text-[13px] text-ink-2">
                {days !== null ? <>Total ({days} dia{days > 1 ? 's' : ''}): <strong className="tnum text-ink">{brl(totalFor(offer, days))}</strong></> : note}
              </p>
            </div>
            {onHistory && (
              <button onClick={() => onHistory(offer)} aria-label={`Ver histórico de preço de ${offer.model}`} className="btn-outline h-9 w-9 shrink-0 !px-0">
                <LineChart className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
          <a href={offer.deepLink} target="_blank" rel="noopener noreferrer" aria-label={`Reservar ${offer.model} na ${provider} (abre em nova aba)`} className="btn-primary mt-4 w-full">
            Reservar <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
