import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  api,
  CATEGORIES,
  stylesKey,
  WEATHER,
  type AppConfig,
  type Category,
  type Item,
  type Person,
  type WeatherTag,
} from '../api';
import { updateItem, type ItemPatch } from '../lib/items';
import { sharedWith } from '../lib/person';
import { setQueryData, useQuery } from '../lib/query';
import { showError } from './Dialogs';
import { Chip, MultiChoice, Toggle } from './Toggle';

const ALL_WEATHER = WEATHER.map((w) => w.id);

export type TagValues = Pick<Item, 'categories' | 'weather' | 'styles' | 'dress'>;

type CategoryChoice = Category | 'dress';
const CATEGORY_OPTIONS: { id: CategoryChoice; label: string }[] = [
  ...CATEGORIES.map((c) => ({ id: c.id, label: c.one })),
  { id: 'dress', label: 'Dress / abaya' },
];

const orderCategories = (set: Set<Category>) => CATEGORIES.map((c) => c.id).filter((id) => set.has(id));

/**
 * Every tag on a piece: what it is, the weather it suits, its styles, and sharing.
 * Each tag type takes any number of values. Taps update at once and save shortly after,
 * so quick tapping never loses a change.
 */
export function TagEditor({
  item,
  showShare = true,
  onCategories,
  onTagsChange,
  applyTags,
}: {
  item: Item;
  showShare?: boolean;
  /** Called as soon as categories change locally (before the save lands). */
  onCategories?: (c: Category[]) => void;
  /** Called whenever any tag changes locally (before the save lands). */
  onTagsChange?: (tags: TagValues) => void;
  /** Push a full set of tags from outside (e.g. Add's "Same as last"); bump seq to re-apply. */
  applyTags?: { tags: TagValues; seq: number } | null;
}) {
  const { data: people } = useQuery<Person[]>('/people');
  const { data: config } = useQuery<AppConfig>('/config');
  const others = sharedWith(people, item.owner);
  const weatherOptional = config?.useWeather === false;
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [tags, setTags] = useState<TagValues>({
    categories: item.categories,
    weather: item.weather,
    styles: item.styles,
    dress: item.dress,
  });
  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  const pending = useRef<ItemPatch>({});
  const timer = useRef(0);

  // A different piece (tagging flow "Next") starts from its own tags.
  useEffect(() => {
    const initial: TagValues = {
      categories: item.categories,
      weather: item.weather,
      styles: item.styles,
      dress: item.dress,
    };
    tagsRef.current = initial;
    setTags(initial);
    setWeatherOpen(false);
  }, [item.id]);

  const flush = () => {
    clearTimeout(timer.current);
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length) updateItem(item.id, patch).catch((e) => showError(e.message));
  };
  useEffect(() => flush, [item.id]); // save anything pending when moving on

  const apply = (patch: Partial<TagValues>, immediate = false) => {
    const next: TagValues = { ...tagsRef.current, ...patch };
    tagsRef.current = next;
    setTags(next);
    if (patch.categories !== undefined) onCategories?.(next.categories);
    onTagsChange?.(next);
    pending.current = { ...pending.current, ...patch };
    clearTimeout(timer.current);
    if (immediate) flush();
    else timer.current = window.setTimeout(flush, 300);
  };

  // External bulk tag apply (e.g. "Same as last" in Add flow).
  const lastAppliedSeq = useRef(applyTags?.seq ?? 0);
  useEffect(() => {
    if (!applyTags || applyTags.seq === lastAppliedSeq.current) return;
    lastAppliedSeq.current = applyTags.seq;
    apply(
      {
        categories: [...applyTags.tags.categories],
        weather: [...applyTags.tags.weather],
        styles: [...applyTags.tags.styles],
        dress: applyTags.tags.dress,
      },
      true,
    );
  }, [applyTags]);

  const isDress = tags.dress && tags.categories.includes('top');
  const allWeather = ALL_WEATHER.every((w) => tags.weather.includes(w));
  const weatherSummary = allWeather ? 'all weather' : tags.weather.join(', ');
  const showWeatherControls = !weatherOptional || weatherOpen;

  // Dress / abaya is stored as category 'top' + dress=true, with no schema change.
  const toggleCategory = (id: CategoryChoice) => {
    const next = new Set(tags.categories);
    if (id === 'dress') {
      if (isDress) {
        next.delete('top');
        apply({ categories: orderCategories(next), dress: false });
      } else {
        next.add('top');
        apply({ categories: orderCategories(next), dress: true });
      }
      return;
    }
    if (id === 'top') {
      if (isDress) {
        apply({ categories: orderCategories(next), dress: false });
      } else if (next.has('top')) {
        next.delete('top');
        apply({ categories: orderCategories(next), dress: false });
      } else {
        next.add('top');
        apply({ categories: orderCategories(next), dress: false });
      }
      return;
    }
    if (next.has(id)) next.delete(id);
    else next.add(id);
    apply({ categories: orderCategories(next) });
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-2 text-label text-muted">What is it?</p>
        <div role="group" aria-label="Category" className="grid grid-cols-3 gap-2">
          {CATEGORY_OPTIONS.map((o) => {
            const selected =
              o.id === 'dress'
                ? isDress
                : o.id === 'top'
                  ? tags.categories.includes('top') && !isDress
                  : tags.categories.includes(o.id);
            return (
              <Chip
                key={o.id}
                on={selected}
                onClick={() => toggleCategory(o.id)}
                className="py-1.5 leading-tight"
              >
                {o.label}
              </Chip>
            );
          })}
        </div>
        {isDress && (
          <p className="mt-2 text-caption text-muted">Outfits with it skip bottoms. Outerwear still goes over it.</p>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between">
          {weatherOptional ? (
            <button
              type="button"
              onClick={() => setWeatherOpen((o) => !o)}
              aria-expanded={weatherOpen}
              className="-my-2 flex min-h-tap items-center gap-1.5 text-label text-muted"
            >
              {weatherOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              <span>Weather (optional)</span>
              {!weatherOpen && weatherSummary && (
                <span className="text-caption">· {weatherSummary}</span>
              )}
            </button>
          ) : (
            <p className="text-label text-muted">
              Weather <span className="text-caption">{tags.weather.length ? '' : '· any if none chosen'}</span>
            </p>
          )}
          {showWeatherControls && (
            <button
              type="button"
              onClick={() => apply({ weather: allWeather ? [] : ALL_WEATHER })}
              className="-my-2 min-h-tap px-1 text-label text-accent"
            >
              {allWeather ? 'Clear' : 'All weather'}
            </button>
          )}
        </div>
        {showWeatherControls && (
          <div className="mt-2">
            <MultiChoice<WeatherTag>
              label="Weather"
              options={WEATHER}
              value={tags.weather}
              onChange={(v) => apply({ weather: v })}
            />
          </div>
        )}
      </div>

      <div>
        <p className="mb-2 text-label text-muted">Style</p>
        <StylePicker value={tags.styles} onChange={(v) => apply({ styles: v })} />
      </div>

      {showShare && others && (
        <Toggle
          on={item.shared}
          onChange={(shared) => updateItem(item.id, { shared }).catch((e) => showError(e.message))}
          label={`Share with ${others}`}
          hint="Shows up in both closets"
        />
      )}
    </div>
  );
}

/** Styles as wrapping chips, plus "Add style" that turns into a text field in place. */
function StylePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { data: styles } = useQuery<string[]>(stylesKey);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const save = async () => {
    const name = draft.trim();
    setAdding(false);
    setDraft('');
    if (!name) return;
    try {
      const list = await api.post<string[]>('/styles', { name });
      setQueryData(stylesKey, () => list);
      const added = list.find((s) => s.toLowerCase() === name.toLowerCase());
      if (added && !value.includes(added)) onChange([...value, added]);
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Could not add style');
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {(styles ?? []).map((s) => (
        <Chip key={s} on={value.includes(s)} onClick={() => onChange(value.includes(s) ? value.filter((v) => v !== s) : [...value, s])}>
          {s}
        </Chip>
      ))}
      {adding ? (
        <input
          autoFocus
          value={draft}
          maxLength={24}
          placeholder="Style name"
          aria-label="New style name"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="min-h-12 w-36 rounded-md border border-line bg-paper px-3 text-label focus:outline-none focus:ring-2 focus:ring-accent"
        />
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="flex min-h-12 items-center gap-1.5 rounded-md border border-dashed border-line px-3 text-label text-muted"
        >
          <Plus size={16} /> Add style
        </button>
      )}
    </div>
  );
}

/** A short summary of a piece's tags, e.g. "Top, Outerwear · cool, windy". */
export function tagSummary(item: Pick<Item, 'categories' | 'weather' | 'dress'>) {
  const cats = item.categories
    .map((c) => (c === 'top' && item.dress ? 'Dress / abaya' : CATEGORIES.find((x) => x.id === c)!.one))
    .join(', ');
  const weather = item.weather.length === WEATHER.length ? 'all weather' : item.weather.join(', ');
  return [cats, weather].filter(Boolean).join(' · ');
}
