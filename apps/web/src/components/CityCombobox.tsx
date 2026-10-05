import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MapPin, Plane } from 'lucide-react';
import { searchLocations, type LocationOption } from '@locfly/shared';
import { splitMatch } from '../lib/highlight';

export interface CityValue {
  /** texto que aparece no campo */
  text: string;
  /** sugestão escolhida (null = texto livre) */
  option: LocationOption | null;
}

interface Props {
  label: string;
  value: CityValue;
  onChange: (value: CityValue) => void;
  placeholder?: string;
  autoFocus?: boolean;
  /** classes do <input> (o painel de busca da home usa um campo "sem caixa") */
  inputClassName?: string;
  /** rótulo visível acima do campo? (o painel da home mostra o próprio) */
  labelClassName?: string;
}

const providersText = (n: number) => `${n} locadora${n === 1 ? '' : 's'}`;

/** Campo de cidade com sugestões enquanto se digita: começa pela inicial e vai afinando. Padrão ARIA combobox. */
export function CityCombobox({ label, value, onChange, placeholder, autoFocus, inputClassName = 'field', labelClassName = 'label' }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [maxH, setMaxH] = useState(416);
  const wrapRef = useRef<HTMLDivElement>(null);
  const options = useMemo(() => searchLocations(value.text), [value.text]);
  const empty = value.text.trim() === '';

  // mantém a opção ativa visível ao navegar com as setas
  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, id]);

  // a lista nunca passa da borda da tela: a altura segue o espaço livre abaixo do campo
  useEffect(() => {
    if (!open) return;
    const update = () => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (r) setMaxH(Math.max(180, Math.min(416, window.innerHeight - r.bottom - 28)));
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [open]);

  // campo muito embaixo na tela: rola um pouco para as sugestões caberem
  function openList() {
    setOpen(true);
    const r = wrapRef.current?.getBoundingClientRect();
    if (r && window.innerHeight - r.bottom < 260) wrapRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // fecha ao clicar fora
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  function choose(option: LocationOption) {
    onChange({ text: option.label, option });
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); setActive(e.key === 'ArrowDown' ? 0 : options.length - 1); return; }
      const n = options.length;
      if (n) setActive((a) => (e.key === 'ArrowDown' ? (a + 1) % n : (a - 1 + n) % n));
    } else if (e.key === 'Enter') {
      if (open && active >= 0 && options[active]) { e.preventDefault(); choose(options[active]!); }
    } else if (e.key === 'Escape') {
      if (open) { e.preventDefault(); setOpen(false); setActive(-1); }
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  }

  // grupo de cada sugestão (o cabeçalho aparece quando o grupo muda em relação à anterior)
  const groups = options.map((o) => (empty ? 'Destinos populares' : o.kind === 'city' ? 'Cidades' : 'Aeroportos'));
  return (
    <div ref={wrapRef} className="relative">
      <label htmlFor={id} className={labelClassName}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={value.text}
        placeholder={placeholder}
        className={inputClassName}
        onFocus={openList}
        onChange={(e) => { onChange({ text: e.target.value, option: null }); setOpen(true); setActive(-1); }}
        onKeyDown={onKeyDown}
      />

      {open && (
        <ul id={listId} role="listbox" aria-label="Sugestões de destino" style={{ maxHeight: maxH }} className="absolute left-0 right-0 top-full z-40 mt-2 min-w-[18rem] overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          {options.length === 0 && (
            <li role="presentation" className="px-3 py-3 text-sm text-muted">
              Nenhum destino encontrado para “{value.text.trim()}”. Você ainda pode buscar pelo texto digitado.
            </li>
          )}
          {options.map((o, i) => {
            const header = groups[i] !== groups[i - 1] ? groups[i] : null;
            const [pre, hit, post] = empty ? [o.label, '', ''] : splitMatch(o.label, value.text);
            const Icon = o.kind === 'airport' ? Plane : MapPin;
            return (
              <li key={`${o.kind}-${o.value}-${o.detail}`} role="presentation">
                {header && <p className="eyebrow px-3 pb-1 pt-2.5">{header}</p>}
                <div
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => { e.preventDefault(); choose(o); }}
                  onMouseMove={() => setActive(i)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === active ? 'bg-sand' : ''}`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink">
                      {pre}{hit && <strong className="font-bold">{hit}</strong>}{post}
                    </span>
                    <span className="block truncate text-xs text-muted">{o.detail}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{providersText(o.providers.length)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
