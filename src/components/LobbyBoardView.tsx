import { useState } from 'react';
import type { LobbyBoardDTO } from '../../shared/types';
import {
  counterStatusLabel,
  formatDuration,
  formatTime,
  priorityLabel,
  priorityTextClass,
} from '../lib/format';

interface LobbyBoardViewProps {
  board: LobbyBoardDTO | null;
  loading: boolean;
}

export function LobbyBoardView({ board, loading }: LobbyBoardViewProps) {
  const [selectedCentreId, setSelectedCentreId] = useState<number | null>(null);

  if (loading && !board) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-80 animate-pulse rounded bg-[#E2E8F0]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-lg bg-[#E2E8F0]" />
          ))}
        </div>
      </div>
    );
  }

  if (!board || board.centres.length === 0) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-[#0F172A]">No active display boards</h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Active service centres and counter calls will appear here automatically.
        </p>
      </div>
    );
  }

  const activeCentre =
    board.centres.find((c) => c.id === selectedCentreId) ?? board.centres[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Lobby display board
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            {activeCentre.name} · {activeCentre.city} · Updated {formatTime(board.generatedAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#E9EEF2] p-1">
          {board.centres.map((centre) => {
            const active = centre.id === activeCentre.id;
            return (
              <button
                key={centre.id}
                type="button"
                onClick={() => setSelectedCentreId(centre.id)}
                className={`rounded px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {centre.name}
              </button>
            );
          })}
        </div>
      </div>

      <section aria-label="Now serving counters">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-[#0F172A]">Now serving</h2>
          <span className="text-xs text-[#64748B] font-mono tabular-nums">
            {activeCentre.counters.filter((c) => c.status === 'ONLINE').length} of{' '}
            {activeCentre.counters.length} counters online
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {activeCentre.counters.map((counter) => {
            const isCalling = counter.currentTokenNumber !== null;
            return (
              <div
                key={counter.counterId}
                className={`flex flex-col justify-between rounded-lg p-6 ${
                  isCalling
                    ? 'bg-[#0B1922] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#0F172A]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      isCalling ? 'text-[#94B8C4]' : 'text-[#0F4C5C]'
                    }`}
                  >
                    {counter.counterCode}
                  </span>
                  <span
                    className={`text-xs ${
                      isCalling
                        ? 'text-[#CBD5E1]'
                        : counter.status === 'ONLINE'
                          ? 'text-[#15803D]'
                          : counter.status === 'PAUSED'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                    }`}
                  >
                    {counter.status === 'ONLINE' && isCalling
                      ? counter.recallCount > 0
                        ? `Recalled ×${counter.recallCount}`
                        : 'Serving'
                      : counterStatusLabel(counter.status)}
                  </span>
                </div>

                <div className="my-5">
                  <p
                    className={`font-mono text-4xl font-semibold tracking-tight tabular-nums ${
                      isCalling ? 'text-white' : 'text-[#94A3B8]'
                    }`}
                  >
                    {counter.currentTokenNumber ?? '—'}
                  </p>
                  {isCalling && counter.currentTokenPriority && counter.currentTokenPriority !== 'NORMAL' && (
                    <p className="mt-1 text-xs font-semibold text-[#FCD34D]">
                      {priorityLabel(counter.currentTokenPriority)} lane
                    </p>
                  )}
                </div>

                <div
                  className={`border-t pt-3 text-xs ${
                    isCalling
                      ? 'border-white/15 text-[#CBD5E1]'
                      : 'border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <p className="truncate font-semibold">{counter.counterName}</p>
                  <p className="mt-0.5 truncate opacity-85">{counter.serviceName}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-label="Upcoming tokens" className="rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-base font-semibold text-[#0F172A]">Upcoming tokens by service</h2>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {activeCentre.services.map((svc) => (
            <div
              key={svc.serviceId}
              className="flex flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0 lg:w-72 shrink-0">
                <p className="font-semibold text-[#0F172A]">{svc.serviceName}</p>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  {svc.waitingCount} waiting · Est. {formatDuration(svc.estimatedWaitSeconds)} ·{' '}
                  {svc.onlineCounters} {svc.onlineCounters === 1 ? 'counter' : 'counters'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                {svc.nextTokens.length === 0 ? (
                  <span className="text-sm text-[#64748B]">No customers waiting</span>
                ) : (
                  svc.nextTokens.map((item) => (
                    <div key={item.tokenNumber} className="flex items-baseline gap-2">
                      <span className="font-mono text-xs text-[#64748B] tabular-nums">
                        #{item.position}
                      </span>
                      <span className="font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                        {item.tokenNumber}
                      </span>
                      {item.priorityLevel !== 'NORMAL' && (
                        <span className={`text-xs ${priorityTextClass(item.priorityLevel)}`}>
                          {priorityLabel(item.priorityLevel)}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
