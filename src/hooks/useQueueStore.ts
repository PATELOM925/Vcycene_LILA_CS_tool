import { useEffect, useMemo, useState } from 'react';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseTicketsCsv } from '../lib/csv';
import { buildHandoffText, type HandoffAudience } from '../lib/handoff';
import { DEFAULT_DATA_DATE, PolicyEngine } from '../lib/policy';
import {
  buildCategoryPills,
  buildHorizonPills,
  detectDuplicatePairs,
  getDuplicatePartner,
  matchesCategoryFilter,
  matchesHorizonFilter,
} from '../lib/signals';
import {
  QueueStore,
  createEmptyPersistedState,
  type CsvImportMode,
  type PersistedQueueState,
} from '../lib/storage';
import type { EvaluatedTicket, TicketStatus } from '../types/ticket';
import type { ActiveFilter } from '../components/OpsRadar';

const BASE_TICKETS = parseTicketsCsv(sampleCsvRaw);
const THEME_KEY = 'lila_theme_v1';
const store = new QueueStore();

export function useQueueStore() {
  const [dataDate, setDataDate] = useState(DEFAULT_DATA_DATE);
  const [persisted, setPersisted] = useState<PersistedQueueState>(() => store.load());
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>({ kind: 'horizon', id: 'all' });
  const [selectedId, setSelectedId] = useState<string | null>('T-104');
  const [expandedTucked, setExpandedTucked] = useState<Record<string, boolean>>({});
  const [importBanner, setImportBanner] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(
    () => typeof window !== 'undefined' && window.localStorage.getItem(THEME_KEY) === 'dark',
  );

  useEffect(() => store.save(persisted), [persisted]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage write errors
    }
  }, [darkMode]);

  const activeBase = persisted.importedBaseTickets ?? BASE_TICKETS;
  const mergedTickets = useMemo(() => QueueStore.apply(activeBase, persisted), [activeBase, persisted]);
  const rankedTickets = useMemo(() => new PolicyEngine(dataDate).rank(mergedTickets), [mergedTickets, dataDate]);
  const duplicatePairs = useMemo(() => detectDuplicatePairs(mergedTickets), [mergedTickets]);
  const horizonPills = useMemo(() => buildHorizonPills(rankedTickets), [rankedTickets]);
  const categoryPills = useMemo(() => buildCategoryPills(rankedTickets, duplicatePairs), [rankedTickets, duplicatePairs]);

  const counts = useMemo(() => {
    let active = 0, duplicate = 0, resolved = 0;
    for (const { ticket } of rankedTickets) {
      const s = ticket.status.toLowerCase();
      if (s === 'resolved') resolved++;
      else if (s === 'duplicate' || Boolean(ticket.duplicateOf)) duplicate++;
      else active++;
    }
    return { active, duplicate, resolved };
  }, [rankedTickets]);

  const tuckedByPrimary = useMemo(() => {
    const map = new Map<string, EvaluatedTicket[]>();
    for (const item of rankedTickets) {
      const parent = item.ticket.duplicateOf;
      if (parent && item.ticket.status.toLowerCase() === 'duplicate') {
        map.set(parent, [...(map.get(parent) ?? []), item]);
      }
    }
    return map;
  }, [rankedTickets]);

  const filteredTickets = useMemo(() => {
    const matching = rankedTickets.filter((item) =>
      activeFilter.kind === 'horizon'
        ? matchesHorizonFilter(item, activeFilter.id)
        : matchesCategoryFilter(item, activeFilter.id, duplicatePairs),
    );
    if (activeFilter.kind === 'category' && activeFilter.id === 'duplicate_pair') return matching;
    return matching.filter((item) => !(item.ticket.duplicateOf && item.ticket.status.toLowerCase() === 'duplicate'));
  }, [rankedTickets, activeFilter, duplicatePairs]);

  const selectedEvaluated = useMemo(
    () => rankedTickets.find((i) => i.ticket.ticket_id === selectedId) ?? filteredTickets[0] ?? null,
    [rankedTickets, filteredTickets, selectedId],
  );

  const selectedOriginalNote = useMemo(
    () =>
      selectedEvaluated
        ? activeBase.find((t) => t.ticket_id === selectedEvaluated.ticket.ticket_id)?.notes ?? ''
        : '',
    [selectedEvaluated, activeBase],
  );

  const selectedDuplicatePartner = selectedEvaluated
    ? getDuplicatePartner(selectedEvaluated.ticket.ticket_id, duplicatePairs)
    : null;

  const isPartnerMarkedDuplicate = Boolean(
    selectedDuplicatePartner &&
      mergedTickets.find((t) => t.ticket_id === selectedDuplicatePartner.partnerId)?.duplicateOf,
  );

  const hasLocalChanges =
    Boolean(persisted.importedBaseTickets) ||
    Object.keys(persisted.statusOverrides).length > 0 ||
    Object.keys(persisted.notes).length > 0 ||
    Object.keys(persisted.drafts).length > 0 ||
    Object.keys(persisted.duplicateLinks).length > 0;

  return {
    dataDate, setDataDate, persisted, activeFilter, setActiveFilter,
    selectedId, setSelectedId, expandedTucked,
    toggleTucked: (id: string) => setExpandedTucked((p) => ({ ...p, [id]: !p[id] })),
    importBanner, setImportBanner, darkMode, toggleDarkMode: () => setDarkMode((d) => !d),
    horizonPills, categoryPills, counts, duplicatePairs, tuckedByPrimary, filteredTickets,
    selectedEvaluated, selectedOriginalNote, selectedDuplicatePartner, isPartnerMarkedDuplicate,
    hasLocalChanges,
    onChangeStatus: (id: string, status: TicketStatus) => {
      if (status.toLowerCase() === 'duplicate') {
        const partner = getDuplicatePartner(id, duplicatePairs);
        if (partner) {
          setPersisted((p) => QueueStore.markDuplicate(p, id, partner.partnerId));
          return;
        }
      }
      setPersisted((p) => QueueStore.setStatus(p, id, status));
    },
    onChangeDraft: (id: string, text: string) => setPersisted((p) => QueueStore.setDraft(p, id, text)),
    onSaveNote: (id: string) => setPersisted((p) => QueueStore.addNote(p, id, p.drafts[id] ?? '')),
    onDiscardDraft: (id: string) => setPersisted((p) => QueueStore.setDraft(p, id, '')),
    onEditNote: (id: string, noteId: string, text: string) => setPersisted((p) => QueueStore.editNote(p, id, noteId, text)),
    onDeleteNote: (id: string, noteId: string) => setPersisted((p) => QueueStore.deleteNote(p, id, noteId)),
    onMarkDuplicate: (dupId: string, primaryId: string) => {
      setPersisted((p) => QueueStore.markDuplicate(p, dupId, primaryId));
      setSelectedId(primaryId);
    },
    onUnmarkDuplicate: (dupId: string) => setPersisted((p) => QueueStore.unmarkDuplicate(p, dupId, 'open')),
    onImportCsv: (rawCsv: string, mode: CsvImportMode): string | null => {
      try {
        const { nextState, summary } = QueueStore.importCsv(activeBase, persisted, rawCsv, mode);
        setPersisted(nextState);
        setImportBanner(summary.message);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to parse CSV.';
      }
    },
    getHandoffText: (audience: HandoffAudience) => buildHandoffText(audience, rankedTickets, persisted.notes, dataDate),
    onResetDemo: () => {
      store.clear();
      setPersisted(createEmptyPersistedState());
      setDataDate(DEFAULT_DATA_DATE);
      setActiveFilter({ kind: 'horizon', id: 'all' });
      setExpandedTucked({});
      setImportBanner(null);
      setSelectedId('T-104');
    },
  };
}
