import { useMemo, useState } from 'react';
import { MessageSquare, Plus, Search, Trash2, X } from 'lucide-react';
import type { ChatSession, MessageLanguage } from '../types/jarvis';
import {
  filterSessions,
  formatRelativeTime,
  getSessionLanguageLabel,
} from '../utils/jarvisEngine';
import { ConfirmDialog } from './ConfirmDialog';

interface HistoryViewProps {
  sessions: ChatSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onClearAll: () => void;
  onNewChat: () => void;
}

export function HistoryView({
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onClearAll,
  onNewChat,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | MessageLanguage>('all');
  const [pendingDelete, setPendingDelete] = useState<ChatSession | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filtered = useMemo(
    () => filterSessions(sessions, query, langFilter),
    [sessions, query, langFilter]
  );

  const nonEmptyCount = sessions.filter((s) => s.messages.length > 0).length;

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-sky-400/15 pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#eef6ff]">
              Chat History
            </h1>
            <p className="mt-1 text-sm text-[#98b2d1]">
              {nonEmptyCount} saved {nonEmptyCount === 1 ? 'conversation' : 'conversations'} · Stored locally on this device
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {sessions.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="min-h-[44px] rounded-xl border border-sky-400/15 bg-white/5 px-4 py-2 text-xs font-medium text-[#98b2d1] hover:border-rose-400/40 hover:text-rose-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onNewChat}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#00b8ff] px-4 py-2 text-xs font-semibold text-[#040812] hover:bg-[#38bdf8] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New chat
            </button>
          </div>
        </header>

        {/* Search & language filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6f89ab] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="history-search-input" className="sr-only">
              Search conversations
            </label>
            <input
              id="history-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles or messages…"
              className="min-h-[44px] w-full rounded-xl border border-sky-400/20 bg-[#0a1428] pl-10 pr-10 py-2.5 text-sm text-[#eef6ff] placeholder:text-[#6f89ab] focus:border-sky-400/55 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#98b2d1] hover:text-[#eef6ff] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            className="grid grid-cols-3 gap-1 rounded-xl border border-sky-400/15 bg-[#0a1428] p-1 shrink-0"
            role="group"
            aria-label="Filter conversations by language"
          >
            {(
              [
                { value: 'all', label: 'All' },
                { value: 'en', label: 'English' },
                { value: 'hi', label: 'हिन्दी' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setLangFilter(opt.value)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  langFilter === opt.value
                    ? 'bg-[#00b8ff]/20 text-sky-200'
                    : 'text-[#98b2d1] hover:text-[#eef6ff]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation list */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-sky-400/20 bg-[#0a1428]/60 px-6 py-12 text-center">
            <MessageSquare className="w-8 h-8 text-sky-400/60 mx-auto" />
            <h2 className="mt-3 font-display text-base font-semibold text-[#eef6ff]">
              No matching conversations
            </h2>
            <p className="mt-1 text-sm text-[#98b2d1]">
              {query || langFilter !== 'all'
                ? 'Try clearing your search or language filter.'
                : 'Start a conversation in English or हिन्दी to build your history.'}
            </p>
            {(query || langFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setLangFilter('all');
                }}
                className="mt-4 min-h-[44px] rounded-xl border border-sky-400/25 bg-white/5 px-4 py-2 text-xs font-medium text-sky-200 hover:bg-sky-400/15 transition-colors cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <ul
            className="divide-y divide-sky-400/12 rounded-2xl border border-sky-400/15 bg-[#0a1428] overflow-hidden"
            data-testid="history-session-list"
          >
            {filtered.map((session) => {
              const lastMsg = session.messages[session.messages.length - 1];
              const isActive = session.id === activeSessionId;
              return (
                <li
                  key={session.id}
                  className={`flex items-center justify-between gap-2 transition-colors ${
                    isActive ? 'bg-sky-400/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className="flex-1 min-w-0 px-4 py-4 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-sm text-[#eef6ff] truncate">
                        {session.title}
                      </span>
                      {isActive && (
                        <span className="text-[11px] font-medium text-sky-300 shrink-0">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#98b2d1] truncate">
                      {lastMsg ? lastMsg.content : 'Empty conversation'}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#6f89ab]">
                      <span>{getSessionLanguageLabel(session)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {session.messages.length}{' '}
                        {session.messages.length === 1 ? 'message' : 'messages'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(session.updatedAt)}</span>
                    </div>
                  </button>

                  <div className="pr-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingDelete(session)}
                      aria-label={`Delete conversation "${session.title}"`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#98b2d1] hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete conversation?"
        description={
          pendingDelete
            ? `This removes "${pendingDelete.title}" from local storage on this device.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteSession(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all chat history?"
        description="All saved conversations on this device will be permanently removed."
        confirmLabel="Clear all"
        destructive
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={() => {
          onClearAll();
          setConfirmClearAll(false);
        }}
      />
    </div>
  );
}
