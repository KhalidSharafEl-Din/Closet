import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Camera, Check, Copy, Images, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, itemsKey, type Item, type PersonId } from '../api';
import { askConfirm, showError } from '../components/Dialogs';
import { ItemImage } from '../components/ItemImage';
import { PrimaryButton } from '../components/Empty';
import { ScreenHeader } from '../components/ScreenHeader';
import { TagEditor, tagSummary, type TagValues } from '../components/TagEditor';
import { dropItem } from '../lib/items';
import { spring } from '../lib/motion';
import { useQuery } from '../lib/query';
import { addPhotos, clearFinished, dismissUpload, retryUpload, useUploads, type Upload } from '../lib/uploads';
import { navigate, setParam, useLocation } from '../router';

/** Last-used tags per person, kept in memory for the session for "Same as last". */
const lastTagsByPerson = new Map<PersonId, TagValues>();

const cloneTags = (t: TagValues): TagValues => ({
  categories: [...t.categories],
  weather: [...t.weather],
  styles: [...t.styles],
  dress: t.dress,
});

function sameTags(a: TagValues, b: TagValues) {
  return (
    a.dress === b.dress &&
    a.categories.length === b.categories.length &&
    a.categories.every((v) => b.categories.includes(v)) &&
    a.weather.length === b.weather.length &&
    a.weather.every((v) => b.weather.includes(v)) &&
    a.styles.length === b.styles.length &&
    a.styles.every((v) => b.styles.includes(v))
  );
}

/**
 * Add: pick or take photos, then tag them one at a time while they upload and their
 * backgrounds are removed. Every choice saves immediately, so leaving midway loses nothing.
 */
export function Add({ person }: { person: PersonId }) {
  const { params } = useLocation();
  const uploads = useUploads(person);
  const { data: items, refresh } = useQuery<Item[]>(itemsKey(person));
  const [extraIds, setExtraIds] = useState<number[]>([]);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [lastTags, setLastTags] = useState<TagValues | null>(() => lastTagsByPerson.get(person) ?? null);
  const activeTagsRef = useRef<{ id: number; tags: TagValues; dirty: boolean } | null>(null);
  const personRef = useRef(person);
  personRef.current = person;

  useEffect(() => {
    setLastTags(lastTagsByPerson.get(person) ?? null);
  }, [person]);

  // Preserve the latest tagged piece in session memory if the user leaves Add mid-batch.
  useEffect(() => () => {
    const active = activeTagsRef.current;
    if (active?.dirty && active.tags.categories.length) {
      lastTagsByPerson.set(personRef.current, cloneTags(active.tags));
    }
  }, []);

  // Coming from Closet's "Tag them": pull in everything that still needs a category.
  useEffect(() => {
    if (params.get('tag') !== 'untagged' || !items) return;
    setExtraIds(items.filter((i) => i.owner === person && !i.categories.length).map((i) => i.id));
    setParam('tag', null, { replace: true });
  }, [params, items, person]);

  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const sessionIds = useMemo(() => {
    const ids = [...extraIds, ...uploads.flatMap((u) => (u.itemId ? [u.itemId] : []))];
    return [...new Set(ids)].filter((id) => byId.has(id));
  }, [extraIds, uploads, byId]);
  const pending = uploads.filter((u) => u.stage !== 'done');

  // Keep polling while cutouts and AI versions are being made.
  const processing = sessionIds.some((id) => {
    const i = byId.get(id);
    return i?.status === 'processing' || i?.ai?.status === 'processing';
  });
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [processing, refresh]);

  // The photo being tagged is pinned, so tagging it doesn't skip ahead before you press Next.
  const firstUntagged = sessionIds.find((id) => !byId.get(id)?.categories.length) ?? null;
  const pinned = currentId !== null && sessionIds.includes(currentId) ? currentId : null;
  useEffect(() => {
    if (pinned === null && firstUntagged !== null) setCurrentId(firstUntagged);
  }, [pinned, firstUntagged]);
  const current = pinned ?? firstUntagged;

  const rememberCurrent = () => {
    if (current == null) return;
    const active = activeTagsRef.current?.id === current ? activeTagsRef.current.tags : byId.get(current);
    if (!active?.categories.length) return;
    const copy = cloneTags(active);
    lastTagsByPerson.set(person, copy);
    setLastTags(copy);
  };

  const pick = (id: number) => {
    if (id !== current) {
      rememberCurrent();
      activeTagsRef.current = null;
    }
    setCurrentId(id);
  };

  const next = () => {
    rememberCurrent();
    activeTagsRef.current = null;
    const at = sessionIds.indexOf(current ?? -1);
    const after = [...sessionIds.slice(at + 1), ...sessionIds.slice(0, at)];
    setCurrentId(after.find((id) => !byId.get(id)?.categories.length) ?? null);
  };

  const finish = () => {
    rememberCurrent();
    activeTagsRef.current = null;
    clearFinished(person);
    setExtraIds([]);
    setCurrentId(null);
  };

  const pickers = <PhotoPickers person={person} />;

  if (!sessionIds.length && !pending.length) {
    const untagged = (items ?? []).filter((i) => i.owner === person && !i.categories.length);
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Add clothes" />
        <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6 pb-[calc(2.5rem+var(--music-space,0px))]">
          <div className="max-w-sm text-center">
            <p className="font-serif text-title">One piece per photo</p>
            <p className="mt-2 text-label text-muted">
              Lay it flat on a plain background. For white pieces, or anything with big white prints,
              use a colored background instead. Add as many as you like, then tag them while they upload.
            </p>
          </div>
          {pickers}
          {untagged.length > 0 && (
            <button
              className="min-h-tap text-label text-accent underline-offset-4 active:underline"
              onClick={() => setExtraIds(untagged.map((i) => i.id))}
            >
              {untagged.length} {untagged.length === 1 ? 'piece needs' : 'pieces need'} a category
            </button>
          )}
        </div>
      </div>
    );
  }

  const item = current != null ? byId.get(current) : undefined;
  const allDone = !item && !pending.length;
  const tagged = sessionIds.filter((id) => byId.get(id)?.categories.length).length;

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title={allDone ? 'All set' : 'Tag your clothes'}>
        <span className="text-label text-muted tabular-nums">
          {tagged} of {sessionIds.length + pending.length}
        </span>
      </ScreenHeader>
      <Strip
        uploads={pending}
        ids={sessionIds}
        byId={byId}
        current={current}
        onPick={pick}
        person={person}
      />
      {allDone ? (
        <Done count={sessionIds.length} person={person} onAddMore={finish} />
      ) : item ? (
        <Tagger
          key={item.id}
          item={item}
          lastTags={lastTags}
          onTagsChange={(tags) => { activeTagsRef.current = { id: item.id, tags, dirty: true }; }}
          onDeleted={() => { activeTagsRef.current = null; }}
          onNext={next}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center text-label text-muted">
          Preparing photos…
        </div>
      )}
    </div>
  );
}

function PhotoPickers({ person, compact }: { person: PersonId; compact?: boolean }) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const onFiles = (files: FileList | null) => {
    if (files?.length) addPhotos(person, files);
  };
  const inputs = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      <input ref={library} type="file" accept="image/*" multiple hidden
        onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
    </>
  );
  if (compact) {
    return (
      <>
        <button
          onClick={() => library.current?.click()}
          className="grid size-14 shrink-0 place-items-center rounded-md border border-dashed border-line text-muted"
          aria-label="Add more photos"
        >
          <Plus size={22} />
        </button>
        {inputs}
      </>
    );
  }
  return (
    <div className="flex w-full max-w-sm flex-col gap-3">
      <motion.button
        whileTap={{ scale: 0.97 }}
        transition={spring.snappy}
        onClick={() => camera.current?.click()}
        className="flex min-h-16 items-center justify-center gap-3 rounded-lg bg-ink text-body font-medium text-on-ink"
      >
        <Camera size={22} /> Take a photo
      </motion.button>
      <motion.button
        whileTap={{ scale: 0.97 }}
        transition={spring.snappy}
        onClick={() => library.current?.click()}
        className="flex min-h-16 items-center justify-center gap-3 rounded-lg bg-stage text-body font-medium"
      >
        <Images size={22} /> Choose photos
      </motion.button>
      {inputs}
    </div>
  );
}

/** Thumbnails of this batch: progress for uploads, thumbnails once they're items. */
function Strip({ uploads, ids, byId, current, onPick, person }: {
  uploads: Upload[];
  ids: number[];
  byId: Map<number, Item>;
  current: number | null;
  onPick: (id: number) => void;
  person: PersonId;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [current]);

  return (
    <div ref={ref} className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-5 py-2 rail:px-8">
      {ids.map((id) => {
        const item = byId.get(id)!;
        return (
          <button
            key={id}
            onClick={() => onPick(id)}
            aria-current={id === current}
            aria-label={item.categories.length ? `Tagged ${item.categories.join(', ')}` : 'Untagged photo'}
            className={`relative flex size-14 shrink-0 items-center justify-center rounded-md bg-stage p-1 transition-opacity ${
              id === current ? 'ring-2 ring-ink' : item.categories.length ? 'opacity-60' : ''
            }`}
          >
            <ItemImage item={item} />
            {item.categories.length > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink text-on-ink">
                <Check size={12} strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
      {uploads.map((u) => (
        <UploadTile key={u.key} upload={u} />
      ))}
      <PhotoPickers person={person} compact />
    </div>
  );
}

function UploadTile({ upload: u }: { upload: Upload }) {
  if (u.stage === 'error') {
    const retry = async () => {
      if (await askConfirm(`${u.error ?? 'Upload failed.'}\n\nTry again?`, { confirmLabel: 'Try again' })) {
        retryUpload(u.key);
      }
    };
    const remove = async () => {
      if (await askConfirm('Remove this failed upload?', { confirmLabel: 'Remove', danger: true })) {
        dismissUpload(u.key);
      }
    };
    return (
      <div className="flex h-14 shrink-0 overflow-hidden rounded-md bg-stage">
        <button
          type="button"
          onClick={retry}
          className="grid size-14 place-items-center text-danger active:bg-line/40"
          aria-label={`Upload failed: ${u.error}. Tap to retry.`}
        >
          <AlertCircle size={20} />
        </button>
        <button
          type="button"
          onClick={remove}
          className="grid h-14 w-12 place-items-center border-l border-line text-muted active:bg-line/40"
          aria-label="Remove failed upload"
        >
          <X size={16} />
        </button>
      </div>
    );
  }
  // A ring that fills as the photo uploads (resizing counts as the first 10%).
  const frac = u.stage === 'uploading' ? 0.1 + u.progress * 0.9 : u.stage === 'resizing' ? 0.05 : 0;
  const r = 10;
  const c = 2 * Math.PI * r;
  return (
    <div className="grid size-14 shrink-0 place-items-center rounded-md bg-stage" aria-label="Uploading">
      <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
        <circle cx="14" cy="14" r={r} fill="none" stroke="var(--line)" strokeWidth="2.5" />
        <circle cx="14" cy="14" r={r} fill="none" stroke="var(--ink)" strokeWidth="2.5"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 200ms linear' }} />
      </svg>
    </div>
  );
}

function Tagger({
  item,
  lastTags,
  onTagsChange,
  onDeleted,
  onNext,
}: {
  item: Item;
  lastTags: TagValues | null;
  onTagsChange: (tags: TagValues) => void;
  onDeleted: () => void;
  onNext: () => void;
}) {
  const [currentTags, setCurrentTags] = useState<TagValues>(() => ({
    categories: item.categories,
    weather: item.weather,
    styles: item.styles,
    dress: item.dress,
  }));
  const [applied, setApplied] = useState<{ tags: TagValues; seq: number } | null>(null);
  const hasCategory = currentTags.categories.length > 0;
  const matchesLast = !!lastTags && sameTags(currentTags, lastTags);

  const handleTagsChange = (tags: TagValues) => {
    setCurrentTags(tags);
    onTagsChange(tags);
  };

  const copyLast = () => {
    if (!lastTags) return;
    setApplied((prev) => ({ tags: lastTags, seq: (prev?.seq ?? 0) + 1 }));
  };

  const remove = async () => {
    if (!(await askConfirm('Delete this photo?', { confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.del(`/items/${item.id}`);
      onDeleted();
      dropItem(item.id);
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Could not delete photo');
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rail:flex-row rail:overflow-visible">
      <div className="relative mx-5 mt-2 min-h-[38svh] flex-1 overflow-hidden rounded-lg bg-stage rail:mx-8 rail:mb-6 rail:min-h-0">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={`${item.id}-${item.status}-${item.useAi}`}
            className="absolute inset-0 flex items-center justify-center px-6 pt-6 pb-10"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={spring.snappy}
          >
            <ItemImage item={item} full className={item.status === 'processing' ? 'opacity-70' : ''} />
          </motion.div>
        </AnimatePresence>
        <p className="absolute inset-x-0 bottom-3 text-center text-caption text-muted">
          {item.status === 'processing' && 'Removing the background…'}
          {item.status === 'ready' && item.ai?.status === 'processing' && 'Making the AI version…'}
          {item.status === 'failed' && "Couldn't remove the background, so the photo is used as is"}
        </p>
      </div>

      <div className="flex shrink-0 flex-col gap-4 px-5 pt-4 pb-[calc(1rem+var(--music-space,0px))] rail:w-[26rem] rail:overflow-y-auto rail:pt-0 rail:pr-8 rail:pl-0">
        {lastTags && (
          <motion.button
            type="button"
            whileTap={matchesLast ? undefined : { scale: 0.98 }}
            transition={spring.snappy}
            onClick={copyLast}
            disabled={matchesLast}
            className="flex min-h-tap w-full items-center gap-2.5 rounded-md border border-line bg-stage/60 px-3.5 text-left text-label transition-opacity active:bg-stage disabled:opacity-50"
          >
            <Copy size={16} className="shrink-0 text-muted" />
            <span className="shrink-0 font-medium">Same as last</span>
            <span className="min-w-0 flex-1 truncate text-right text-caption text-muted">
              {[tagSummary(lastTags), lastTags.styles.join(', ')].filter(Boolean).join(' · ')}
            </span>
          </motion.button>
        )}
        <TagEditor item={item} onTagsChange={handleTagsChange} applyTags={applied} />
        {/* Pinned so Next is always one thumb-tap away, even when the controls scroll. */}
        <div className="sticky bottom-0 -mx-5 -mb-4 flex items-center gap-3 bg-paper px-5 py-3 rail:mx-0 rail:mb-0 rail:px-0">
          <button
            onClick={remove}
            className="grid size-tap shrink-0 place-items-center rounded-full text-muted active:bg-stage"
            aria-label="Delete photo"
          >
            <Trash2 size={20} />
          </button>
          <div className="flex-1 [&>button]:w-full">
            <PrimaryButton onClick={onNext} disabled={!hasCategory}>
              Next
            </PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}

function Done({ count, person, onAddMore }: { count: number; person: PersonId; onAddMore: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-[calc(2.5rem+var(--music-space,0px))] text-center">
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={spring.settle}
        className="grid size-16 place-items-center rounded-full bg-ink text-on-ink"
      >
        <Check size={28} strokeWidth={2.5} />
      </motion.span>
      <p className="font-serif text-title">
        {count === 1 ? 'One piece added' : `${count} pieces added`}
      </p>
      <div className="flex w-full max-w-xs flex-col gap-3">
        <PrimaryButton onClick={() => { onAddMore(); navigate(`/${person}/closet`, { replace: true }); }}>
          See your closet
        </PrimaryButton>
        <button onClick={onAddMore} className="min-h-tap rounded-full text-label font-medium active:bg-stage">
          Add more
        </button>
      </div>
    </div>
  );
}
