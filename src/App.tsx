import { useState } from 'react';
import { getDuplicatePartner } from './lib/signals';
import { useQueueStore } from './hooks/useQueueStore';
import { HeaderBar } from './components/HeaderBar';
import { ImportCsvModal } from './components/ImportCsvModal';
import { OpsRadar } from './components/OpsRadar';
import { TicketCard } from './components/TicketCard';
import { TicketDrawer } from './components/TicketDrawer';

export default function App() {
  const q = useQueueStore();
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-stone-900 transition-colors dark:bg-[#111512] dark:text-stone-100">
      <HeaderBar
        dataDate={q.dataDate}
        onChangeDate={q.setDataDate}
        hasLocalChanges={q.hasLocalChanges}
        onResetDemo={q.onResetDemo}
        onOpenImport={() => setImportOpen(true)}
        darkMode={q.darkMode}
        onToggleDarkMode={q.toggleDarkMode}
      />

      <ImportCsvModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={q.onImportCsv}
      />

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-12">
        <section className="space-y-2.5 lg:col-span-7" aria-label="Ticket queue">
          {q.importBanner && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              <span>CSV imported: {q.importBanner}</span>
              <button
                type="button"
                onClick={() => q.setImportBanner(null)}
                aria-label="Dismiss import summary"
                className="rounded px-1 text-emerald-700 hover:bg-emerald-200/60 dark:text-emerald-300"
              >
                ×
              </button>
            </div>
          )}

          <OpsRadar
            horizonPills={q.horizonPills}
            categoryPills={q.categoryPills}
            activeFilter={q.activeFilter}
            activeCount={q.counts.active}
            duplicateCount={q.counts.duplicate}
            resolvedCount={q.counts.resolved}
            visibleCount={q.filteredTickets.length}
            onSelectFilter={q.setActiveFilter}
            getHandoffText={q.getHandoffText}
          />

          {q.filteredTickets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500 dark:border-[#2c3830] dark:bg-[#181e1a] dark:text-stone-400">
              No tickets match this filter on {q.dataDate}.
            </div>
          ) : (
            <div className="space-y-2">
              {q.filteredTickets.map((item) => {
                const id = item.ticket.ticket_id;
                const tucked =
                  q.activeFilter.kind === 'category' && q.activeFilter.id === 'duplicate_pair'
                    ? []
                    : (q.tuckedByPrimary.get(id) ?? []);
                return (
                  <TicketCard
                    key={id}
                    evaluated={item}
                    selected={q.selectedEvaluated?.ticket.ticket_id === id}
                    hasDraft={Boolean(q.persisted.drafts[id])}
                    isDuplicatePair={getDuplicatePartner(id, q.duplicatePairs) !== null}
                    tuckedDuplicates={tucked}
                    showTucked={Boolean(q.expandedTucked[id])}
                    onToggleTucked={() => q.toggleTucked(id)}
                    onSelect={q.setSelectedId}
                    selectedTicketId={q.selectedEvaluated?.ticket.ticket_id ?? null}
                  />
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5" aria-label="Ticket detail drawer">
          <TicketDrawer
            evaluated={q.selectedEvaluated}
            originalNote={q.selectedOriginalNote}
            savedNotes={q.selectedEvaluated ? (q.persisted.notes[q.selectedEvaluated.ticket.ticket_id] ?? []) : []}
            draftText={q.selectedEvaluated ? (q.persisted.drafts[q.selectedEvaluated.ticket.ticket_id] ?? '') : ''}
            duplicatePartner={q.selectedDuplicatePartner}
            isPartnerMarkedDuplicate={q.isPartnerMarkedDuplicate}
            onSelectTicket={q.setSelectedId}
            onChangeStatus={q.onChangeStatus}
            onChangeDraft={q.onChangeDraft}
            onSaveNote={q.onSaveNote}
            onDiscardDraft={q.onDiscardDraft}
            onEditNote={q.onEditNote}
            onDeleteNote={q.onDeleteNote}
            onMarkDuplicate={q.onMarkDuplicate}
            onUnmarkDuplicate={q.onUnmarkDuplicate}
            getHandoffText={q.getHandoffText}
          />
        </section>
      </main>
    </div>
  );
}
