import { useEffect, useMemo, useState } from 'react';
import sampleCsvRaw from './data/tickets.csv?raw';
import { parseTicketsCsv } from './lib/csv';
import { DEFAULT_DATA_DATE, rankTickets } from './lib/policy';
import {
  buildCategoryPills,
  buildHorizonPills,
  detectDuplicatePairs,
  getDuplicatePartner,
  matchesCategoryFilter,
  matchesHorizonFilter,
} from './lib/signals';
import {
  addTicketNote,
  applyPersistedState,
  clearQueueState,
  createEmptyPersistedState,
  deleteTicketNote,
  discardNoteDraft,
  editTicketNote,
  loadQueueState,
  markTicketDuplicate,
  saveQueueState,
  setNoteDraft,
  setTicketStatus,
  unmarkTicketDuplicate,
  type PersistedQueueState,
} from './lib/storage';
import type { EvaluatedTicket, TicketStatus } from './types/ticket';
import { HeaderBar } from './components/HeaderBar';
import { OpsRadar, type ActiveFilter } from './components/OpsRadar';
import { TicketCard } from './components/TicketCard';
import { TicketDrawer } from './components/TicketDrawer';

const BASE_TICKETS = parseTicketsCsv(sampleCsvRaw);
const THEME_STORAGE_KEY = 'lila_theme_v1';

export default function App() {
  const [dataDate, setDataDate] = useState<string>(DEFAULT_DATA_DATE);
  const [persisted, setPersisted] = useState<PersistedQueueState>(() =>
    loadQueueState(),
  );
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>({
    kind: 'horizon',
    id: 'all',
  });
  const [selectedId, setSelectedId] = useState<string | null>('T-104');
  const [expandedTucked, setExpandedTucked] = useState<Record<string, boolean>>(
    {},
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  });

  useEffect(() => {
    saveQueueState(persisted);
  }, [persisted]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        darkMode ? 'dark' : 'light',
      );
    } catch {
      // Ignore storage write errors
    }
  }, [darkMode]);

  const mergedTickets = useMemo(
    () => applyPersistedState(BASE_TICKETS, persisted),
    [persisted],
  );

  const rankedTickets = useMemo(
    () => rankTickets(mergedTickets, dataDate),
    [mergedTickets, dataDate],
  );

  const duplicatePairs = useMemo(
    () => detectDuplicatePairs(mergedTickets),
    [mergedTickets],
  );

  const horizonPills = useMemo(
    () => buildHorizonPills(rankedTickets),
    [rankedTickets],
  );

  const categoryPills = useMemo(
    () => buildCategoryPills(rankedTickets, duplicatePairs),
    [rankedTickets, duplicatePairs],
  );

  // Active vs duplicate vs resolved summary counts
  const { activeCount, duplicateCount, resolvedCount } = useMemo(() => {
    let active = 0;
    let duplicate = 0;
    let resolved = 0;
    for (const item of rankedTickets) {
      const s = item.ticket.status.toLowerCase();
      if (s === 'resolved') resolved++;
      else if (s === 'duplicate' || Boolean(item.ticket.duplicateOf))
        duplicate++;
      else active++;
    }
    return { activeCount: active, duplicateCount: duplicate, resolvedCount: resolved };
  }, [rankedTickets]);

  // Map primaryId -> confirmed tucked duplicates
  const tuckedByPrimary = useMemo(() => {
    const map = new Map<string, EvaluatedTicket[]>();
    for (const item of rankedTickets) {
      const parentId = item.ticket.duplicateOf;
      if (parentId && item.ticket.status.toLowerCase() === 'duplicate') {
        const list = map.get(parentId) ?? [];
        list.push(item);
        map.set(parentId, list);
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

    // Keep tucked duplicates visible directly in the Duplicate Pair view;
    // otherwise tuck them underneath their primary card.
    if (
      activeFilter.kind === 'category' &&
      activeFilter.id === 'duplicate_pair'
    ) {
      return matching;
    }

    return matching.filter(
      (item) =>
        !(
          item.ticket.duplicateOf &&
          item.ticket.status.toLowerCase() === 'duplicate'
        ),
    );
  }, [rankedTickets, activeFilter, duplicatePairs]);

  const selectedEvaluated = useMemo(() => {
    if (!selectedId) return filteredTickets[0] ?? null;
    return (
      rankedTickets.find((item) => item.ticket.ticket_id === selectedId) ??
      filteredTickets[0] ??
      null
    );
  }, [rankedTickets, filteredTickets, selectedId]);

  const originalNote = useMemo(() => {
    if (!selectedEvaluated) return '';
    return (
      BASE_TICKETS.find(
        (t) => t.ticket_id === selectedEvaluated.ticket.ticket_id,
      )?.notes ?? ''
    );
  }, [selectedEvaluated]);

  const selectedDuplicatePartner = useMemo(() => {
    if (!selectedEvaluated) return null;
    return getDuplicatePartner(
      selectedEvaluated.ticket.ticket_id,
      duplicatePairs,
    );
  }, [selectedEvaluated, duplicatePairs]);

  const isPartnerMarkedDuplicate = useMemo(() => {
    if (!selectedDuplicatePartner) return false;
    const partnerTicket = mergedTickets.find(
      (t) => t.ticket_id === selectedDuplicatePartner.partnerId,
    );
    return Boolean(
      partnerTicket &&
        partnerTicket.status.toLowerCase() === 'duplicate' &&
        partnerTicket.duplicateOf,
    );
  }, [selectedDuplicatePartner, mergedTickets]);

  const hasLocalChanges =
    Object.keys(persisted.statusOverrides).length > 0 ||
    Object.keys(persisted.notes).length > 0 ||
    Object.keys(persisted.drafts).length > 0 ||
    Object.keys(persisted.duplicateLinks).length > 0;

  // Selecting 'duplicate' on EITHER side of a pair links cleanly to its partner
  const handleStatusChange = (ticketId: string, status: TicketStatus) => {
    if (status.toLowerCase() === 'duplicate') {
      const partner = getDuplicatePartner(ticketId, duplicatePairs);
      if (partner) {
        setPersisted((prev) =>
          markTicketDuplicate(prev, ticketId, partner.partnerId),
        );
        return;
      }
    }
    setPersisted((prev) => setTicketStatus(prev, ticketId, status));
  };

  const handleDraftChange = (ticketId: string, text: string) => {
    setPersisted((prev) => setNoteDraft(prev, ticketId, text));
  };

  const handleSaveNote = (ticketId: string) => {
    setPersisted((prev) =>
      addTicketNote(prev, ticketId, prev.drafts[ticketId] ?? ''),
    );
  };

  const handleDiscardDraft = (ticketId: string) => {
    setPersisted((prev) => discardNoteDraft(prev, ticketId));
  };

  const handleEditNote = (
    ticketId: string,
    noteId: string,
    newText: string,
  ) => {
    setPersisted((prev) => editTicketNote(prev, ticketId, noteId, newText));
  };

  const handleDeleteNote = (ticketId: string, noteId: string) => {
    setPersisted((prev) => deleteTicketNote(prev, ticketId, noteId));
  };

  const handleMarkDuplicate = (duplicateId: string, primaryId: string) => {
    setPersisted((prev) => markTicketDuplicate(prev, duplicateId, primaryId));
    setSelectedId(primaryId);
  };

  const handleUnmarkDuplicate = (duplicateId: string) => {
    setPersisted((prev) => unmarkTicketDuplicate(prev, duplicateId, 'open'));
  };

  const handleResetDemo = () => {
    clearQueueState();
    setPersisted(createEmptyPersistedState());
    setDataDate(DEFAULT_DATA_DATE);
    setActiveFilter({ kind: 'horizon', id: 'all' });
    setExpandedTucked({});
    setSelectedId('T-104');
  };

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-stone-900 transition-colors dark:bg-[#111512] dark:text-stone-100">
      <HeaderBar
        dataDate={dataDate}
        onChangeDate={setDataDate}
        hasLocalChanges={hasLocalChanges}
        onResetDemo={handleResetDemo}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-12">
        {/* Left Pane: Filter Popover + Compact Prioritized Queue */}
        <section className="space-y-2.5 lg:col-span-7" aria-label="Ticket queue">
          <OpsRadar
            horizonPills={horizonPills}
            categoryPills={categoryPills}
            activeFilter={activeFilter}
            activeCount={activeCount}
            duplicateCount={duplicateCount}
            resolvedCount={resolvedCount}
            visibleCount={filteredTickets.length}
            onSelectFilter={setActiveFilter}
          />

          {filteredTickets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500 dark:border-[#2c3830] dark:bg-[#181e1a] dark:text-stone-400">
              No tickets match this filter on {dataDate}.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTickets.map((item) => {
                const id = item.ticket.ticket_id;
                const tucked =
                  activeFilter.kind === 'category' &&
                  activeFilter.id === 'duplicate_pair'
                    ? []
                    : (tuckedByPrimary.get(id) ?? []);
                return (
                  <TicketCard
                    key={id}
                    evaluated={item}
                    selected={selectedEvaluated?.ticket.ticket_id === id}
                    hasDraft={Boolean(persisted.drafts[id])}
                    isDuplicatePair={
                      getDuplicatePartner(id, duplicatePairs) !== null
                    }
                    tuckedDuplicates={tucked}
                    showTucked={Boolean(expandedTucked[id])}
                    onToggleTucked={() =>
                      setExpandedTucked((prev) => ({
                        ...prev,
                        [id]: !prev[id],
                      }))
                    }
                    onSelect={setSelectedId}
                    selectedTicketId={selectedEvaluated?.ticket.ticket_id ?? null}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Right Pane: Immediately Editable Ticket Drawer */}
        <section className="lg:col-span-5" aria-label="Ticket detail drawer">
          <TicketDrawer
            evaluated={selectedEvaluated}
            originalNote={originalNote}
            savedNotes={
              selectedEvaluated
                ? (persisted.notes[selectedEvaluated.ticket.ticket_id] ?? [])
                : []
            }
            draftText={
              selectedEvaluated
                ? (persisted.drafts[selectedEvaluated.ticket.ticket_id] ?? '')
                : ''
            }
            duplicatePartner={selectedDuplicatePartner}
            isPartnerMarkedDuplicate={isPartnerMarkedDuplicate}
            onSelectTicket={setSelectedId}
            onChangeStatus={handleStatusChange}
            onChangeDraft={handleDraftChange}
            onSaveNote={handleSaveNote}
            onDiscardDraft={handleDiscardDraft}
            onEditNote={handleEditNote}
            onDeleteNote={handleDeleteNote}
            onMarkDuplicate={handleMarkDuplicate}
            onUnmarkDuplicate={handleUnmarkDuplicate}
          />
        </section>
      </main>
    </div>
  );
}
