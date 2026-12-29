import { translate } from 'app/language';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Checkbox, Input, Modal, Space, Spin, message } from 'antd';
import { BookOutlined, FileTextOutlined } from '@ant-design/icons';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { readerApi, type ReaderFile, type ReaderNote, type ReaderState } from './api';
import BookViewer, { type ReaderFormat } from './BookViewer';
import type { PageSwipe } from './usePageTurnAnimation';
import { ToolbarHost } from './ReaderToolbar';
import { ReaderActivity, type ReaderActivityState, TimerButton } from 'components/readingTimer';
import './reader.css';
import AddBookNote from 'components/activeBook/allActiveBooks/item/addBookNote';

type Location = { position: string; fraction: number };
type Draft = {
  position: string;
  fraction?: number;
  fileVersion: string;
  readingNumber?: number;
  conflict?: boolean;
};

function positionLabel(position?: string | null, fraction?: number) {
  if (position && /^page:[1-9]\d{0,8}$/.test(position))
    return ` · ${translate('p.')} ${position.slice(5)}`;

  return fraction === undefined ? '' : ` · ${Math.round(fraction * 100)}%`;
}

const isMobileReader = () =>
  window.innerWidth <= 700 ||
  !!window.matchMedia?.('(pointer: coarse) and (max-height: 500px)').matches;

const clearNativeSelection = () => {
  window.getSelection()?.removeAllRanges();
  document.querySelectorAll('iframe').forEach((frame) => {
    try {
      frame.contentDocument?.getSelection()?.removeAllRanges();
    } catch {
      /* The reader only embeds same-origin chapters. */
    }
  });
};

const createDraftStorage = () => {
  const ownedDrafts = new Map<string, string>();

  return {
    read(key: string): string | null {
      let value: string | null = null;
      try {
        value = sessionStorage.getItem(key);
      } catch {
        /* Storage may be unavailable. */
      }

      if (!value) {
        try {
          value = localStorage.getItem(key);
        } catch {
          /* Storage may be unavailable. */
        }

        if (value)
          try {
            sessionStorage.setItem(key, value);
          } catch {
            /* Storage may be unavailable. */
          }
      }

      if (value) ownedDrafts.set(key, value);

      return value;
    },
    write(key: string, value: string): void {
      ownedDrafts.set(key, value);
      try {
        sessionStorage.setItem(key, value);
      } catch {
        /* Storage may be unavailable. */
      }

      try {
        localStorage.setItem(key, value);
      } catch {
        /* Progress can still be saved over the network. */
      }
    },
    remove(key: string): void {
      try {
        if (localStorage.getItem(key) === ownedDrafts.get(key)) localStorage.removeItem(key);
      } catch {
        /* Storage may be unavailable. */
      }

      ownedDrafts.delete(key);
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Storage may be unavailable. */
      }
    },
  };
};

export default function Reader() {
  const { activeBookId = '' } = useParams();
  const [params] = useSearchParams();

  return (
    <ReaderForBook
      key={activeBookId}
      activeBookId={activeBookId}
      quoteFileVersion={params.get('quoteFileVersion')}
      quoteLocation={params.get('quoteLocation')}
    />
  );
}

function ReaderForBook({
  activeBookId,
  quoteFileVersion,
  quoteLocation,
}: {
  activeBookId: string;
  quoteFileVersion: string | null;
  quoteLocation: string | null;
}) {
  const draftStorage = useMemo(createDraftStorage, []);
  const [notesOpen, setNotesOpen] = useState(false);
  const selectionSaving = useRef(false);
  const [mobile, setMobile] = useState(isMobileReader);
  useEffect(() => {
    const resize = () => setMobile(isMobileReader());
    window.addEventListener('resize', resize);

    return () => window.removeEventListener('resize', resize);
  }, []);
  const [panelsVisible, setPanelsVisible] = useState(!mobile);
  const [help, setHelp] = useState(() => {
    try {
      return localStorage.getItem('reader-navigation-help') !== 'seen';
    } catch {
      return true;
    }
  });
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null);
  const [progressHost, setProgressHost] = useState<HTMLDivElement | null>(null);
  const swipe = useRef<PageSwipe>(null);
  const controls = useRef<(doc: Document) => void>(() => {});
  const activity = useRef<ReaderActivityState>({});
  useLayoutEffect(() => {
    let lastWheel = 0;
    let touch: {
      x: number;
      y: number;
      time: number;
      lastX: number;
      lastTime: number;
      velocity: number;
      dragging: boolean;
      selection?: Range;
      canPanLeft: boolean;
      canPanRight: boolean;
    } | null = null;
    const clearSelection = () => {
      clearNativeSelection();
      setSelection(null);
    };

    const navigate = (direction: 'previous' | 'next') => {
      const button = document.querySelector<HTMLButtonElement>(
        '[data-reader-turn="' + direction + '"]:not(:disabled)',
      );
      if (!button) return;
      clearSelection();
      button.click();
    };

    const interactive = (target: EventTarget | null) =>
      !!(target as Element | null)?.closest?.(
        'button, input, textarea, select, a, [role="slider"], .reader-progress, .reader-position-bar, [role="option"], [role="listbox"], [contenteditable], .reader-overlay, [role="dialog"], .reader-help',
      );
    const key = (event: KeyboardEvent) => {
      if (document.querySelector('.reader-help')) return;
      if (event.key === 'Control' && !event.repeat) {
        setPanelsVisible(true);

        return;
      }

      if (interactive(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        navigate(event.key === 'ArrowLeft' ? 'previous' : 'next');
      }
    };

    const wheel = (event: WheelEvent) => {
      if (
        document.querySelector('.reader-help') ||
        event.ctrlKey ||
        event.metaKey ||
        !event.deltaY ||
        interactive(event.target) ||
        !document.querySelector('.reader-viewer-toolbar') ||
        document.querySelector('.reader-viewer-toolbar[data-scroll="true"]')
      )
        return;
      event.preventDefault();
      if (Date.now() - lastWheel < 400) return;
      lastWheel = Date.now();
      navigate(event.deltaY < 0 ? 'previous' : 'next');
    };

    const cancel = () => {
      if (touch?.dragging) swipe.current?.cancel();
      touch = null;
    };

    const selectedRange = (event: TouchEvent) => {
      const selection = (event.currentTarget as Document).getSelection();

      return selection && !selection.isCollapsed ? selection.getRangeAt(0) : undefined;
    };

    const selecting = (event: TouchEvent) => {
      const range = selectedRange(event);
      const initial = touch?.selection;

      return (
        range &&
        (!initial ||
          range.compareBoundaryPoints(Range.START_TO_START, initial) !== 0 ||
          range.compareBoundaryPoints(Range.END_TO_END, initial) !== 0)
      );
    };

    const start = (event: TouchEvent) => {
      cancel();
      const page = (event.target as Element | null)?.closest?.(
        '[data-reader-pan], [data-reader-page]',
      );
      touch =
        event.touches.length === 1 &&
        !interactive(event.target) &&
        (event.currentTarget !== document ||
          // The EPUB page can still be sliding when the next gesture starts.
          (event.target as Element | null)?.closest?.('.reader-view'))
          ? {
              x: event.touches[0].screenX ?? event.touches[0].clientX,
              lastX: 0,
              lastTime: event.timeStamp,
              velocity: 0,
              dragging: false,
              selection: selectedRange(event)?.cloneRange(),
              y: event.touches[0].clientY,
              time: Date.now(),
              canPanLeft: !!page && page.scrollLeft > 1,
              canPanRight: !!page && page.scrollLeft + page.clientWidth < page.scrollWidth - 1,
            }
          : null;
    };

    const track = (dx: number, time: number) => {
      if (!touch) return;
      const elapsed = time - touch.lastTime;
      if (dx !== touch.lastX) touch.velocity = (dx - touch.lastX) / Math.max(1, elapsed);
      else if (elapsed > 100) touch.velocity = 0;
      touch.lastX = dx;
      touch.lastTime = time;
      touch.dragging = !!swipe.current?.move(dx);
    };

    const move = (event: TouchEvent) => {
      if (!touch) return;
      if (event.touches.length !== 1 || selecting(event)) return cancel();

      // The EPUB iframe moves under the finger, so its client coordinates change.
      const point = event.touches[0];
      const dx = (point.screenX ?? point.clientX) - touch.x;
      const dy = point.clientY - touch.y;
      if (!touch.dragging) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
        if (Math.abs(dx) <= Math.abs(dy) * 1.5 || (dx > 0 ? touch.canPanLeft : touch.canPanRight))
          return cancel();
      }

      track(dx, event.timeStamp);
      if (touch.dragging && event.cancelable) event.preventDefault();
    };

    const end = (event: TouchEvent) => {
      if (!touch || !event.changedTouches.length || selecting(event)) return cancel();
      const first = touch;
      const doc = event.currentTarget as Document;
      const point = event.changedTouches[0],
        dx = (point.screenX ?? point.clientX) - first.x,
        dy = point.clientY - first.y;
      if (first.dragging) track(dx, event.timeStamp);
      touch = null;
      if (first.dragging) {
        if (event.cancelable) event.preventDefault();
        const direction = swipe.current?.commit(first.velocity);
        if (direction) navigate(direction);

        return;
      }

      if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx > 0 ? first.canPanLeft : first.canPanRight) return;
        navigate(dx > 0 ? 'previous' : 'next');

        return;
      }

      if (Math.abs(dx) > 15 || Math.abs(dy) > 15 || Date.now() - first.time > 500) return;
      // Suppress the synthetic click on controls revealed under the finger.
      if (event.cancelable) event.preventDefault();
      if (isMobileReader() && !first.canPanLeft && !first.canPanRight) {
        // Paginated EPUB frames can span many screen widths.
        const left = doc.defaultView?.frameElement?.getBoundingClientRect().left ?? 0;
        const fraction = (left + point.clientX) / window.innerWidth;
        if (fraction < 1 / 3 || fraction > 2 / 3) {
          navigate(fraction < 1 / 3 ? 'previous' : 'next');

          return;
        }
      }

      if (first.selection) return clearSelection();
      setPanelsVisible((value) => !value);
    };

    const input = () => activity.current.input?.();
    const inputEvents = ['keydown', 'pointerdown', 'touchstart', 'wheel', 'scroll'];
    const attach = (doc: Document) => {
      inputEvents.forEach((event) => doc.addEventListener(event, input, true));
      doc.addEventListener('keydown', key);
      doc.addEventListener('wheel', wheel, { passive: false });
      doc.addEventListener('touchstart', start, { passive: true });
      doc.addEventListener('touchmove', move, { passive: false });
      doc.addEventListener('touchend', end, { passive: false });
      doc.addEventListener('touchcancel', cancel);
    };

    const detach = (doc: Document) => {
      inputEvents.forEach((event) => doc.removeEventListener(event, input, true));
      doc.removeEventListener('keydown', key);
      doc.removeEventListener('wheel', wheel);
      doc.removeEventListener('touchstart', start);
      doc.removeEventListener('touchmove', move);
      doc.removeEventListener('touchend', end);
      doc.removeEventListener('touchcancel', cancel);
    };

    const documents = new Set<Document>();
    controls.current = (doc) => {
      if (!documents.has(doc)) {
        documents.add(doc);
        attach(doc);
      }
    };

    controls.current(document);

    // Safari can keep its selection handles after the chapter iframe is detached.
    window.addEventListener('pagehide', clearSelection);

    return () => {
      window.removeEventListener('pagehide', clearSelection);
      clearNativeSelection();
      documents.forEach(detach);
      controls.current = () => {};
    };
  }, []);
  const [selection, setSelection] = useState<{
    source: Document;
    text: string;
    x: number;
    y: number;
    location?: string;
  } | null>(null);
  const [selectionMenu, setSelectionMenu] = useState(false);
  const selectionRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (!selectionRef.current?.contains(event.target as Node)) setSelection(null);
    };

    document.addEventListener('pointerdown', dismiss);

    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);
  useLayoutEffect(() => {
    if (!selection) return;
    const { source } = selection;
    // Clicking inside a selection can collapse it after mouseup.
    const dismiss = () => {
      if (!source.getSelection()?.toString().trim()) setSelection(null);
    };

    source.addEventListener('selectionchange', dismiss);

    return () => source.removeEventListener('selectionchange', dismiss);
  }, [selection]);
  const showSelection = (selected: string, rect: DOMRect, location?: string, source = document) => {
    if (!selected.trim()) {
      setSelection(null);

      return;
    }

    setSelection({
      source,
      text: selected,
      x: Math.max(8, Math.min(window.innerWidth - 200, rect.left)),
      y: Math.max(8, rect.top - 44),
      location: location && location.length <= 2048 ? location : undefined,
    });
    setSelectionMenu(false);
  };

  const [state, setState] = useState<ReaderState | null>(null);
  const stateRef = useRef<ReaderState | null>(null);
  const [data, setData] = useState<ReaderFile & { format: ReaderFormat }>();
  const [rangeError, setRangeError] = useState(false);
  const onRangeError = useCallback(() => {
    setData(undefined);
    setRangeError(true);
  }, []);
  const [notes, setNotes] = useState<ReaderNote[]>([]);
  const [notesError, setNotesError] = useState(false);
  const [notesLoading, setNotesLoading] = useState(true);
  const notesRequest = useRef(0);
  const refreshNotes = useCallback(async () => {
    const request = ++notesRequest.current;
    setNotesLoading(true);
    try {
      const latest = await readerApi.notes(activeBookId);
      if (request !== notesRequest.current) return null;
      setNotes(latest);
      setNotesError(false);

      return latest;
    } catch (error) {
      if (request !== notesRequest.current) return null;
      setNotesError(true);
      throw error;
    } finally {
      if (request === notesRequest.current) setNotesLoading(false);
    }
  }, [activeBookId]);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<ReaderNote | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const [noteConflict, setNoteConflict] = useState<string | null>(null);
  const [deleteNoteConflict, setDeleteNoteConflict] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const noteSavingRef = useRef(false);
  const noteDraftVersion = useRef(0);
  const [current, setCurrent] = useState('page:1');
  useEffect(() => {
    setSelection(null);
  }, [current]);
  const [targetPosition, setTargetPosition] = useState<{ position: string } | null>(null);
  const [status, setStatus] = useState('Loading…');
  const [noFile, setNoFile] = useState(false);
  const [recovery, setRecovery] = useState<Draft | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [remotePosition, setRemotePosition] = useState<ReaderState | null>(null);
  const recoveryRef = useRef(false);
  const indexingPosition = useRef(false);
  const draftKey = 'reader-position:' + activeBookId;
  const pending = useRef<(Location & { sessionId?: string }) | null>(null);
  const saving = useRef<ReturnType<typeof readerApi.position> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const activeBookRef = useRef(activeBookId);
  activeBookRef.current = activeBookId;
  const loadRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    // The local draft must be confirmed again, even when retrying the same file.
    clearTimeout(timer.current);
    pending.current = null;
    indexingPosition.current = false;
    stateRef.current = null;
    recoveryRef.current = false;
    setRecovery(null);
    setRemotePosition(null);
    setRangeError(false);
    setStatus('Loading…');
    setNoFile(false);
    let bookExists = false;
    let denied = false;
    const notesLoaded = refreshNotes()
      .then((notes) => {
        if (request !== loadRequest.current || !notes) return false;
        bookExists = true;

        return true;
      })
      .catch((error: any) => {
        if (request !== loadRequest.current) return false;
        if ([401, 403, 404].includes(error.response?.status)) {
          denied = true;
          stateRef.current = null;
          setState(null);
          setData(undefined);
          setNoFile(false);
          setStatus(
            error.response?.status === 404
              ? 'This book is unavailable. Return to your active books.'
              : 'Could not load the reader.',
          );
        }

        return false;
      });
    try {
      const next = await readerApi.state(activeBookId);
      if (denied || request !== loadRequest.current) return;
      if (!next) {
        const verified = await notesLoaded;
        if (denied || request !== loadRequest.current) return;
        if (!verified) throw new Error('Unable to verify active book');
        stateRef.current = null;
        setState(null);
        setData(undefined);
        setNoFile(true);
        setNotesOpen(true);
        setStatus('');

        return;
      }

      bookExists = true;
      const pdf = next.fileName.toLowerCase().endsWith('.pdf');
      const [file, format] = await Promise.all([
        readerApi.file(activeBookId, next.version, pdf),
        pdf
          ? import('./PdfDocument').then((module) => module.pdfFormat)
          : import('./EpubDocument').then((module) => module.epubFormat),
      ]);
      if (denied || request !== loadRequest.current) return;
      stateRef.current = next;
      setTargetPosition(null);
      setState(next);
      setData({ ...file, format });
      setCurrent(next.position ?? (pdf ? 'page:1' : 'epub:0:0'));
      const draft = draftStorage.read(draftKey);
      if (draft) {
        try {
          const saved = JSON.parse(draft);
          if (
            Number.isInteger(saved.page) &&
            Number.isInteger(saved.total) &&
            saved.page > 0 &&
            saved.total >= saved.page
          ) {
            saved.position = 'page:' + saved.page;
            saved.fraction = saved.page / saved.total;
          }

          if (
            typeof saved.position === 'string' &&
            saved.position.length <= 2048 &&
            ((Number.isFinite(saved.fraction) && saved.fraction >= 0 && saved.fraction <= 1) ||
              (!pdf && saved.fraction === undefined && /^epubcfi\(.+\)$/.test(saved.position))) &&
            typeof saved.fileVersion === 'string'
          ) {
            if ((saved.readingNumber ?? 1) !== (next.readingNumber ?? 1)) {
              draftStorage.remove(draftKey);
              setStatus('This draft belongs to an earlier reading.');

              return;
            }

            if (
              saved.fileVersion === next.version &&
              saved.position === next.position &&
              !next.progressRestorePending
            ) {
              draftStorage.remove(draftKey);
            } else {
              recoveryRef.current = true;
              setRecovery(saved);
            }

            setStatus('');
          } else {
            draftStorage.remove(draftKey);
            setStatus('');
          }
        } catch {
          draftStorage.remove(draftKey);
          setStatus('');
        }
      } else
        setStatus(
          quoteFileVersion && quoteLocation && next.version !== quoteFileVersion
            ? 'This quote belongs to a different version of the book file.'
            : '',
        );
    } catch (error: any) {
      if (denied || request !== loadRequest.current) return;
      stateRef.current = null;
      setState(null);
      setData(undefined);
      setNoFile(false);
      setStatus(
        error.response?.status === 404 && !bookExists
          ? 'This book is unavailable. Return to your active books.'
          : 'Could not load the reader.',
      );
    }
  }, [activeBookId, draftKey, draftStorage, quoteFileVersion, quoteLocation, refreshNotes]);
  useEffect(() => {
    const requests = loadRequest;
    void load();

    return () => {
      requests.current++;
    };
  }, [load]);
  const save = useCallback(async () => {
    if (recoveryRef.current || saving.current || !pending.current || !stateRef.current) return;
    const requestState = stateRef.current;
    const item = pending.current;
    setStatus('');
    let failed = false;
    try {
      saving.current = readerApi.position(
        activeBookId,
        { ...requestState, sessionId: item.sessionId },
        item.position,
        item.fraction,
      );
      const result = await saving.current;
      if (activeBookRef.current !== activeBookId || stateRef.current !== requestState) return;
      if (result === null) {
        recoveryRef.current = true;
        setRecovery({
          ...pending.current,
          fileVersion: requestState.version,
          readingNumber: requestState.readingNumber,
          conflict: true,
        });

        return;
      }

      stateRef.current = {
        ...stateRef.current,
        position: item.position,
        positionVersion: result.positionVersion,
        progressRestorePending: false,
      };
      if (pending.current.position === item.position) {
        pending.current = null;
        draftStorage.remove(draftKey);
      }

      setStatus('');
    } catch {
      if (activeBookRef.current !== activeBookId || stateRef.current !== requestState) return;
      failed = true;
      setStatus('Position not saved. Retry.');
    } finally {
      saving.current = null;
      if (
        !failed &&
        pending.current &&
        stateRef.current &&
        activeBookRef.current === activeBookId &&
        !recoveryRef.current
      )
        void save();
    }
  }, [activeBookId, draftKey, draftStorage]);
  const saveBeforeFinish = async () => {
    if (recoveryRef.current || indexingPosition.current) return false;
    clearTimeout(timer.current);
    await save();
    try {
      while (saving.current) await saving.current;
    } catch {
      return false;
    }

    return !pending.current && !recoveryRef.current;
  };

  useEffect(() => {
    let check = 0;
    const flush = () => {
      check++;
      clearTimeout(timer.current);
      if (!recoveryRef.current) void save();
    };

    const busy = () =>
      recoveryRef.current || indexingPosition.current || pending.current || saving.current;
    const resume = async () => {
      const request = ++check;
      // The browser may have suspended the response to the save on hide.
      if (saving.current) await saving.current.catch(() => {});
      const previous = stateRef.current;
      if (request !== check || !previous || busy() || document.hidden) return;
      const latest = await readerApi.state(activeBookId).catch(() => null);
      if (
        request !== check ||
        busy() ||
        previous !== stateRef.current ||
        !latest?.position ||
        latest.version !== previous.version ||
        (latest.readingNumber ?? 1) !== (previous.readingNumber ?? 1) ||
        latest.positionVersion === previous.positionVersion
      )
        return;

      if (latest.position === previous.position) {
        stateRef.current = latest;

        return;
      }

      recoveryRef.current = true;
      setRemotePosition(latest);
    };

    const visibility = () => (document.hidden ? flush() : void resume());
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) void resume();
    };

    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', flush);
    window.addEventListener('pageshow', show);

    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('pageshow', show);
      flush();
    };
  }, [activeBookId, save]);

  const choosePosition = (jump: boolean) => {
    if (!remotePosition?.position) return;
    // Acknowledge the version either way. Staying must not write back until the next turn.
    stateRef.current = jump ? remotePosition : { ...remotePosition, position: current };
    recoveryRef.current = false;
    setRemotePosition(null);
    if (jump) setTargetPosition({ position: remotePosition.position });
  };

  useEffect(() => {
    const retry = () => {
      if (!recoveryRef.current) void save();
    };

    window.addEventListener('online', retry);

    return () => window.removeEventListener('online', retry);
  }, [save]);
  const onLocation = useCallback(
    (position: string, fraction?: number) => {
      setCurrent(position);
      if (!stateRef.current || recoveryRef.current) return;
      if (
        position.startsWith('page:') &&
        pending.current?.position === position &&
        pending.current.fraction === fraction
      )
        return;
      indexingPosition.current = false;
      if (
        !saving.current &&
        !stateRef.current.progressRestorePending &&
        stateRef.current.position === position
      ) {
        if (!pending.current && position.startsWith('page:')) return;
        pending.current = null;
        clearTimeout(timer.current);
        draftStorage.remove(draftKey);
        setStatus('');

        return;
      }

      draftStorage.write(
        draftKey,
        JSON.stringify({
          position,
          fraction,
          fileVersion: stateRef.current.version,
          readingNumber: stateRef.current.readingNumber,
        }),
      );
      setStatus('');
      clearTimeout(timer.current);
      // EPUB can report a real position before the percentage index is ready.
      if (fraction === undefined) {
        indexingPosition.current = true;

        return;
      }

      pending.current = { position, fraction, sessionId: activity.current.sessionId };
      if (stateRef.current.progressRestorePending) void save();
      else
        timer.current = setTimeout(() => {
          void save();
        }, 800);
    },
    [save, draftKey, draftStorage],
  );
  const saveNote = async () => {
    if (!text.trim() || noteSavingRef.current) return;
    noteSavingRef.current = true;
    setNoteSaving(true);
    const submittedVersion = noteDraftVersion.current;
    try {
      if (editing) await readerApi.updateNote(activeBookId, editing, text);
      else
        await readerApi.addNote(activeBookId, text, state?.version ?? null, state ? current : null);
      if (noteDraftVersion.current === submittedVersion) {
        setText('');
        setEditing(null);
      }

      try {
        const latest = await refreshNotes();
        if (editing && noteDraftVersion.current !== submittedVersion) {
          const saved = latest?.find((note) => note.id === editing.id);
          // Keep conflict detection if someone changed the note again after this save.
          if (saved && saved.text === text)
            setEditing((current) => (current === editing ? saved : current));
        }
      } catch {
        setStatus('Note saved, but the list could not be refreshed.');
      }
    } catch (error: any) {
      if (editing && error.response?.status === 409 && editingRef.current?.id === editing.id) {
        setNoteConflict(editing.id);
        setStatus(
          'This note changed elsewhere. Your draft is still available; reload notes to review the latest version.',
        );
      } else setStatus('Note not saved. Your text is still available.');
    } finally {
      noteSavingRef.current = false;
      setNoteSaving(false);
    }
  };

  return (
    <main className={panelsVisible ? 'reader-page' : 'reader-page reader-panels-hidden'}>
      {remotePosition && (
        <Modal
          open
          title={
            <Space>
              <BookOutlined className="reader-position-icon" aria-hidden />
              {translate('Reading position changed')}
            </Space>
          }
          okText={translate('Jump to saved position')}
          cancelText={translate('Stay here')}
          onOk={() => choosePosition(true)}
          onCancel={() => choosePosition(false)}
          centered
        >
          {translate('Go to the position saved on another device?')}
          {remotePosition.position?.startsWith('page:') && (
            <div>
              {translate('Page')} {remotePosition.position.slice(5)}
            </div>
          )}
        </Modal>
      )}
      <div className="reader-overlay">
        <header className="reader-header">
          <div className="reader-header-left">
            <Link to="/activeBooks">{translate('← Active books')}</Link>
            <Checkbox
              className="reader-hide-panels"
              checked={!panelsVisible}
              onChange={(event) => setPanelsVisible(!event.target.checked)}
            >
              {translate('Hide panels (Ctrl to show)')}
            </Checkbox>
            <strong className="reader-book-title" title={state?.bookTitle}>
              {state?.bookTitle?.trim() || translate('Reader')}
            </strong>
          </div>
          {(state || noFile) && (
            <div className="reader-actions" ref={setActionsHost}>
              {state && <TimerButton activeBookId={activeBookId} beforeFinish={saveBeforeFinish} />}
              <Button
                className="reader-open-notes"
                aria-label={translate('View private notes')}
                aria-expanded={notesOpen}
                icon={<FileTextOutlined />}
                onClick={() => setNotesOpen(true)}
              >
                <span className="reader-notes-label">{translate('View private notes')}</span>
              </Button>
            </div>
          )}
        </header>
        <div className="reader-toolbar-host" ref={setToolbarHost} />
        {(status || rangeError || noFile) && (
          <div className="reader-status">
            <div role="status">
              {!notesOpen &&
                (status === 'Loading…' ? (
                  <Spin aria-label={translate('Loading…')} />
                ) : (
                  translate(status)
                ))}
              {status.includes('Retry') && (
                <Button onClick={() => void save()}>{translate('Retry')}</Button>
              )}
              {rangeError && translate('Could not load the reader.')}
              {(rangeError || status === 'Could not load the reader.') && (
                <Button onClick={() => void load()}>{translate('Retry loading')}</Button>
              )}
            </div>
            {noFile && <p>{translate('Add a book file on the active books page.')}</p>}
          </div>
        )}
        {recovery && (
          <div className="reader-recovery" role="alert">
            <div className="reader-recovery-copy">
              <BookOutlined className="reader-position-icon" aria-hidden />
              <div>
                <strong>{translate('Where would you like to continue reading?')}</strong>
                <p>
                  {translate(
                    recovery.fileVersion !== state?.version
                      ? 'The file was replaced; this position cannot be restored.'
                      : recovery.conflict
                        ? 'The reading position changed in another tab or on another device.'
                        : 'Your last position was saved only on this device.',
                  )}
                </p>
              </div>
            </div>
            <div className="reader-recovery-actions">
              {state && recovery.fileVersion === state.version && (
                <Button
                  type="primary"
                  disabled={restoring}
                  loading={restoring}
                  onClick={async () => {
                    setRestoring(true);
                    try {
                      const latest = await readerApi.state(activeBookId);
                      if (!latest || latest.version !== recovery.fileVersion) {
                        setStatus('The file was replaced; this position cannot be restored.');

                        return;
                      }

                      if ((latest.readingNumber ?? 1) !== (recovery.readingNumber ?? 1)) {
                        setStatus('This draft belongs to an earlier reading.');

                        return;
                      }

                      stateRef.current = latest;
                      recoveryRef.current = false;
                      setRecovery(null);
                      setTargetPosition({ position: recovery.position });
                      if (recovery.fraction === undefined) {
                        indexingPosition.current = true;
                        setStatus('');

                        return;
                      }

                      pending.current = {
                        position: recovery.position,
                        fraction: recovery.fraction,
                      };
                      void save();
                    } catch {
                      setStatus('Could not resolve the conflict. Try again.');
                    } finally {
                      setRestoring(false);
                    }
                  }}
                >
                  {translate('From this device') +
                    positionLabel(recovery.position, recovery.fraction)}
                </Button>
              )}
              <Button
                disabled={restoring}
                onClick={() => {
                  recoveryRef.current = false;
                  setRecovery(null);
                  pending.current = null;
                  draftStorage.remove(draftKey);
                  void load();
                }}
              >
                {translate('From your account') +
                  (recovery.conflict ? '' : positionLabel(state?.position))}
              </Button>
            </div>
          </div>
        )}
      </div>
      {state && data && help && (
        <div
          className="reader-help"
          role="dialog"
          aria-modal="true"
          aria-label={translate('Reader controls')}
        >
          <div className="reader-help-card">
            <span className="reader-help-icon" aria-hidden="true">
              ← →
            </span>
            <h2>{translate('Make reading your own')}</h2>
            {!mobile && <p>{translate('Use ← and → or the mouse wheel to turn pages.')}</p>}
            {mobile && (
              <p>
                {translate(
                  'Tap the center to show or hide controls. Tap the edges or swipe to turn pages. Hold a word to select it.',
                )}
              </p>
            )}
            {!mobile && (
              <p>
                {translate(
                  'On a computer, hide the panels with the checkbox and press Ctrl to bring them back. Ctrl + wheel changes the size.',
                )}
              </p>
            )}
            <Button
              autoFocus
              type="primary"
              onClick={() => {
                try {
                  localStorage.setItem('reader-navigation-help', 'seen');
                } catch {
                  /* Reading remains available without storage. */
                }

                setHelp(false);
              }}
            >
              {translate('Start reading')}
            </Button>
          </div>
        </div>
      )}

      <div className="reader-content">
        <div className="reader-document">
          <ToolbarHost.Provider
            value={{ toolbar: toolbarHost, actions: actionsHost, progress: progressHost }}
          >
            {state && data && (
              <BookViewer
                {...data}
                onRangeError={onRangeError}
                mobile={mobile}
                swipe={swipe}
                key={state.version}
                version={state.version}
                initialPosition={state.position}
                quoteLocation={state.version === quoteFileVersion ? quoteLocation : null}
                targetPosition={targetPosition}
                onLocation={onLocation}
                onPosition={onLocation}
                onSelection={showSelection}
                onSelectionClear={() => setSelection(null)}
                onDocument={(doc) => controls.current(doc)}
              >
                {!help && !recovery && !remotePosition && (
                  <ReaderActivity
                    activeBookId={activeBookId}
                    fileVersion={state.version}
                    readingNumber={state.readingNumber ?? 1}
                    activity={activity}
                  />
                )}
              </BookViewer>
            )}
          </ToolbarHost.Provider>
        </div>
        <div
          ref={selectionRef}
          className="reader-selection"
          hidden={!selection}
          style={{ left: selection?.x, top: selection?.y }}
        >
          <Button
            aria-label={translate('Selection actions')}
            icon={<FileTextOutlined />}
            onClick={() => setSelectionMenu((value) => !value)}
            aria-expanded={selectionMenu}
          />
          <div className="reader-selection-menu" hidden={!selectionMenu}>
            <Button
              onClick={async () => {
                if (!selection || selectionSaving.current) return;
                selectionSaving.current = true;
                try {
                  await readerApi.addNote(
                    activeBookId,
                    selection.text,
                    state?.version ?? null,
                    state ? current : null,
                  );
                  setSelection(null);
                  message.success(translate('Book note has been successfully added'), 6);
                  void refreshNotes().catch(() => {});
                } catch {
                  message.error(translate('Failed to add note. Try again'), 6);
                } finally {
                  selectionSaving.current = false;
                }
              }}
            >
              {translate('Add private note')}
            </Button>
            <AddBookNote
              activeBookId={activeBookId}
              publicQuote
              initialText={selection?.text}
              location={
                state && selection?.location
                  ? { quoteFileVersion: state.version, quoteLocation: selection.location }
                  : undefined
              }
              trigger={
                <Button onClick={clearNativeSelection}>{translate('Publish a quote')}</Button>
              }
            />
            <Button onClick={() => setSelection(null)}>{translate('Close')}</Button>
          </div>
        </div>
        <Modal
          title={translate('Private notes')}
          open={notesOpen}
          onCancel={() => setNotesOpen(false)}
          footer={null}
          forceRender
          className="reader-notes"
        >
          {(state || noFile) && (
            <section aria-label={translate('Private notes')}>
              <p role="status">
                {notesOpen && translate(status)}{' '}
                {notesOpen && status.includes('Retry') && (
                  <Button onClick={() => void save()}>{translate('Retry')}</Button>
                )}
              </p>
              {notesLoading && <p role="status">{translate('Loading…')}</p>}
              {notesError && (
                <div role="alert">
                  {translate('Could not load private notes.')}{' '}
                  <Button
                    onClick={() => {
                      void refreshNotes().catch(() => {});
                    }}
                  >
                    {translate('Retry loading notes')}
                  </Button>
                </div>
              )}
              <Input.TextArea
                aria-label={translate('Note text')}
                value={text}
                maxLength={30000}
                onChange={(e) => {
                  noteDraftVersion.current++;
                  setText(e.target.value);
                }}
                rows={4}
              />
              <Space>
                <Button
                  onClick={() => void saveNote()}
                  disabled={!text.trim() || noteSaving || !!noteConflict}
                  loading={noteSaving}
                >
                  {editing ? translate('Save changes') : translate('Add private note')}
                </Button>
                {editing && (
                  <Button
                    onClick={() => {
                      noteDraftVersion.current++;
                      setNoteConflict(null);
                      setEditing(null);
                      setText('');
                    }}
                  >
                    {translate('Cancel editing')}
                  </Button>
                )}
              </Space>
              {noteConflict && (
                <Button
                  onClick={async () => {
                    const draftVersion = noteDraftVersion.current;
                    try {
                      const latest = await refreshNotes();
                      if (!latest) return;
                      if (noteDraftVersion.current !== draftVersion) return;
                      const updated = latest.find((note) => note.id === noteConflict);
                      setEditing(updated ?? null);
                      setNoteConflict(null);
                      setStatus(
                        updated
                          ? 'Notes reloaded. Review the latest note below; your draft is still available.'
                          : 'The note was deleted elsewhere. You can save your draft as a new note.',
                      );
                    } catch {
                      setStatus('Could not reload notes. Your draft is still available.');
                    }
                  }}
                >
                  {translate('Reload notes')}
                </Button>
              )}
              {deleteNoteConflict && (
                <Button
                  onClick={async () => {
                    try {
                      if (!(await refreshNotes())) return;
                      setDeleteNoteConflict(false);
                      setStatus('Notes reloaded. Review the latest version before deleting.');
                    } catch {
                      setStatus('Could not reload notes. Your draft is still available.');
                    }
                  }}
                >
                  {translate('Reload notes after deletion conflict')}
                </Button>
              )}
              {notes.map((note) => (
                <Card key={note.id} size="small" style={{ marginTop: 16 }}>
                  <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{note.text}</p>
                  <Space>
                    <Button
                      onClick={() => {
                        noteDraftVersion.current++;
                        setNoteConflict(null);
                        setEditing(note);
                        setText(note.text);
                      }}
                    >
                      {translate('Edit')}
                    </Button>
                    <Button
                      danger
                      onClick={() =>
                        Modal.confirm({
                          title: translate('Delete note?'),
                          okText: translate('OK'),
                          cancelText: translate('Cancel'),
                          onOk: async () => {
                            try {
                              await readerApi.deleteNote(activeBookId, note.id, note.version);
                              if (editingRef.current?.id === note.id) {
                                noteDraftVersion.current++;
                                setEditing(null);
                                setNoteConflict(null);
                                setText((draft) => (draft === note.text ? '' : draft));
                              }

                              setNotes((previous) =>
                                previous.filter((item) => item.id !== note.id),
                              );
                              try {
                                await refreshNotes();
                              } catch {
                                setStatus('Note deleted, but the list could not be refreshed.');
                              }
                            } catch (error: any) {
                              if (error.response?.status === 409) {
                                setDeleteNoteConflict(true);
                                setStatus(
                                  'This note changed elsewhere and was not deleted. Reload notes before trying again.',
                                );
                              } else setStatus('Could not delete the note. Try again.');
                            }
                          },
                        })
                      }
                    >
                      {translate('Delete')}
                    </Button>
                  </Space>
                </Card>
              ))}
            </section>
          )}
        </Modal>
      </div>
      <div className="reader-position-bar" ref={setProgressHost} />
    </main>
  );
}
