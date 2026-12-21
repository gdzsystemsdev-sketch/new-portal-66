import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, LogIn, LogOut, StickyNote } from 'lucide-react';
import TeamGate from '@/pages/team/TeamGate';
import { subscribe } from '@/lib/snapshotStore';
import {
  CATEGORY_BLOCK_CLASS,
  CATEGORY_DOT_CLASS,
  addDays,
  fmtDuration,
  durationMinutes,
  fmtTime,
  fmtWeekRange,
  isoDate,
  startOfWeek,
  weekDays,
} from '@/lib/schedule';
import { loadActiveTeamMember } from '@/lib/teamViewing';
import {
  STATUS_PILL,
  checkInShift,
  checkOutShift,
  loadTeamShifts,
  saveHandoffNote,
  type TeamShift,
} from '@/lib/teamShifts';

/* User-visible dates are strict dd/mm/yyyy (shifts store ISO yyyy-mm-dd). */
function fmtDmY(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return dateIso;
  return String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + y;
}

function fmtClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}

function ShiftCard({
  shift,
  onCheckIn,
  onCheckOut,
  onNoteChange,
}: {
  shift: TeamShift;
  onCheckIn: () => void;
  onCheckOut: () => void;
  onNoteChange: (note: string) => void;
}) {
  return (
    <div
      className={
        'rounded-2xl border p-5 transition-colors ' +
        (shift.status === 'Live Now'
          ? 'border-[#FF1493]/50 bg-[#FF1493]/[0.06]'
          : 'border-white/10 bg-[#0A0A0A]')
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold text-white">{shift.modelName}</p>
          <p className="mt-1 text-xs text-[#888888]">
            {fmtDmY(shift.date)} · {fmtTime(shift.start)} – {fmtTime(shift.end)} ·{' '}
            {fmtDuration(durationMinutes({ start_time: shift.start, end_time: shift.end }))}
          </p>
        </div>
        <span
          className={
            'inline-block shrink-0 rounded-full border px-3 py-1 text-[10px] font-semibold ' +
            STATUS_PILL[shift.status]
          }
        >
          {shift.status}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {shift.platforms.length === 0 ? (
          <span className="text-xs text-[#666666]">No platform set</span>
        ) : (
          shift.platforms.map((platform) => (
            <span
              key={platform}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[11px] text-white"
            >
              <span className={'h-1.5 w-1.5 rounded-full ' + CATEGORY_DOT_CLASS[shift.category]} />
              {platform}
            </span>
          ))
        )}
        {shift.sandbox && (
          <span className="rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[11px] text-[#888888]">
            Preview
          </span>
        )}
      </div>

      {shift.notes && <p className="mt-3 text-xs leading-relaxed text-[#888888]">{shift.notes}</p>}

      {(shift.checkInAt || shift.checkOutAt) && (
        <p className="mt-3 text-[11px] text-[#666666]">
          {shift.checkInAt && <>Checked in {fmtClock(shift.checkInAt)}</>}
          {shift.checkInAt && shift.checkOutAt && ' · '}
          {shift.checkOutAt && <>Checked out {fmtClock(shift.checkOutAt)}</>}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {shift.status === 'Upcoming' && (
          <button
            onClick={onCheckIn}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#FF1493] px-4 text-xs font-bold text-white transition-opacity hover:opacity-90"
          >
            <LogIn size={14} /> Check In
          </button>
        )}
        {shift.status === 'Live Now' && (
          <button
            onClick={onCheckOut}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#FF1493] px-4 text-xs font-bold text-white transition-opacity hover:opacity-90"
          >
            <LogOut size={14} /> Check Out
          </button>
        )}
      </div>

      <div className="mt-4">
        <p className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-[#666666]">
          <StickyNote size={11} /> Shift Handoff Note
        </p>
        <textarea
          value={shift.handoffNote}
          onChange={(e) => onNoteChange(e.target.value)}
          rows={3}
          placeholder="Top spenders, regulars, goals hit, notes for the next shift…"
          className="min-h-[72px] w-full resize-none rounded-xl border border-white/10 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder:text-[#555555] outline-none transition-colors focus:border-[#FF1493]"
        />
      </div>
    </div>
  );
}

function TeamScheduleInner() {
  const [member, setMember] = useState(() => loadActiveTeamMember());
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const reload = () => setMember(loadActiveTeamMember());
    return subscribe(reload);
  }, []);

  // Re-derive Live Now status as clock time passes.
  useEffect(() => {
    const timer = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const shifts = useMemo(
    () => loadTeamShifts(member).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [member, tick]
  );

  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const weekStartIso = isoDate(weekStart);
  const weekEndIso = isoDate(addDays(weekStart, 6));
  const todayIso = isoDate(new Date());

  const weekShifts = useMemo(
    () => shifts.filter((s) => s.date >= weekStartIso && s.date <= weekEndIso),
    [shifts, weekStartIso, weekEndIso]
  );

  const upcoming = useMemo(
    () => shifts.filter((s) => s.date > todayIso || (s.date === todayIso && s.status !== 'Completed')),
    [shifts, todayIso]
  );

  if (!member) return null;

  const byDate = new Map<string, TeamShift[]>();
  for (const shift of weekShifts) {
    const list = byDate.get(shift.date) ?? [];
    list.push(shift);
    byDate.set(shift.date, list);
  }

  const handleCheckIn = (shift: TeamShift) => {
    checkInShift(member, shift);
  };
  const handleCheckOut = (shift: TeamShift) => {
    checkOutShift(member, shift);
  };
  const handleNoteChange = (shift: TeamShift, note: string) => {
    saveHandoffNote(member, shift, note);
  };

  return (
    <div>
      <div className="mb-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FF1493]/15 text-[#FF1493]">
            <CalendarDays size={20} />
          </span>
          <h1 className="text-3xl font-semibold tracking-tight text-white">My Shifts &amp; Schedule</h1>
        </div>
        <p className="mt-2 text-sm text-[#888888]">
          {member.fullName ? `Your assigned duty blocks, ${member.fullName.split(' ')[0]}.` : 'Your assigned duty blocks and upcoming shifts.'}
        </p>
      </div>

      {shifts.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#0A0A0A] p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-[#888888]">
            <CalendarDays size={20} />
          </span>
          <p className="text-sm font-medium text-white">No shifts assigned yet</p>
          <p className="max-w-sm text-xs leading-relaxed text-[#666666]">
            Shifts the agency assigns to you appear here automatically, on the same schedule the Admin
            portal manages.
          </p>
        </div>
      ) : (
        <>
          {/* KPI row */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
              <p className="text-[11px] tracking-wide text-[#888888]">THIS WEEK</p>
              <p className="mt-3 text-3xl font-semibold text-white">{weekShifts.length}</p>
              <p className="mt-2 text-xs text-[#666666]">
                {fmtDuration(weekShifts.reduce((sum, s) => sum + durationMinutes({ start_time: s.start, end_time: s.end }), 0))} booked
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
              <p className="text-[11px] tracking-wide text-[#888888]">UPCOMING</p>
              <p className="mt-3 text-3xl font-semibold text-white">{upcoming.length}</p>
              <p className="mt-2 text-xs text-[#666666]">Shifts still ahead of you</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
              <p className="text-[11px] tracking-wide text-[#888888]">LIVE NOW</p>
              <p
                className={
                  'mt-3 text-3xl font-semibold ' +
                  (weekShifts.some((s) => s.status === 'Live Now') ? 'text-[#FF1493]' : 'text-white')
                }
              >
                {shifts.filter((s) => s.status === 'Live Now').length}
              </p>
              <p className="mt-2 text-xs text-[#666666]">Currently checked in</p>
            </div>
          </div>

          {/* Calendar — same weekly grid & styling as the Admin Schedule */}
          <div className="mt-10 rounded-2xl border border-white/10 bg-[#0A0A0A]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-white">WEEKLY SHIFT CALENDAR</h2>
                <p className="mt-1 text-xs text-[#888888]">Your week · dates shown dd/mm/yyyy</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setWeekStart((prev) => addDays(prev, -7))}
                  className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#111111] px-3 py-2 text-xs text-[#888888] transition-colors hover:border-white/25 hover:text-white"
                >
                  <ChevronLeft size={13} />
                  Previous Week
                </button>
                <button
                  onClick={() => setWeekStart(startOfWeek(new Date()))}
                  className="rounded-lg border border-white/10 bg-[#111111] px-3 py-2 text-xs text-[#888888] transition-colors hover:border-white/25 hover:text-white"
                >
                  Current Week
                </button>
                <button
                  onClick={() => setWeekStart((prev) => addDays(prev, 7))}
                  className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#111111] px-3 py-2 text-xs text-[#888888] transition-colors hover:border-white/25 hover:text-white"
                >
                  Next Week
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
            <p className="px-6 pt-4 text-xs text-[#666666]">Week of {fmtWeekRange(weekStart)}</p>

            <div className="grid grid-cols-1 gap-px bg-white/5 p-4 sm:grid-cols-4 lg:grid-cols-7">
              {days.map((day, index) => {
                const dayIso = isoDate(day);
                const dayShifts = (byDate.get(dayIso) ?? []).sort((a, b) => a.start.localeCompare(b.start));
                const isToday = dayIso === todayIso;
                return (
                  <div
                    key={dayIso}
                    className={
                      'flex min-h-[180px] flex-col bg-[#0A0A0A] ' +
                      (index >= 5 ? 'sm:col-span-2 lg:col-span-1' : '')
                    }
                  >
                    <div className="border-b border-white/10 px-3 py-3">
                      <p
                        className={
                          'text-xs font-medium uppercase tracking-wide ' +
                          (isToday ? 'text-[#FF1493]' : 'text-[#888888]')
                        }
                      >
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index]}
                      </p>
                      <p className={'mt-0.5 text-sm font-semibold ' + (isToday ? 'text-[#FF1493]' : 'text-white')}>
                        {day.getDate()}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#555555]">{fmtDmY(dayIso)}</p>
                    </div>
                    <div className="flex-1 space-y-2 p-2">
                      {dayShifts.length === 0 ? (
                        <div className="flex h-full min-h-[90px] items-center justify-center rounded-xl border border-dashed border-white/5 text-[10px] uppercase tracking-wide text-[#555555]">
                          No shifts
                        </div>
                      ) : (
                        dayShifts.map((shift) => (
                          <div
                            key={shift.id}
                            className={'rounded-xl border p-2.5 ' + CATEGORY_BLOCK_CLASS[shift.category]}
                          >
                            <p className="truncate text-xs font-semibold text-white">{shift.modelName}</p>
                            <p className="mt-1 flex items-center gap-1 text-[10px] text-[#888888]">
                              <Clock size={9} />
                              {fmtTime(shift.start)} – {fmtTime(shift.end)}
                            </p>
                            <p className="mt-1.5 flex items-center gap-1 truncate text-[10px] text-[#888888]">
                              <span
                                className={'h-1.5 w-1.5 shrink-0 rounded-full ' + CATEGORY_DOT_CLASS[shift.category]}
                              />
                              {shift.platforms.join(' · ') || 'Stream'}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Shift detail cards with actions */}
          <div className="mt-10 space-y-4">
            {shifts.map((shift) => (
              <ShiftCard
                key={shift.id}
                shift={shift}
                onCheckIn={() => handleCheckIn(shift)}
                onCheckOut={() => handleCheckOut(shift)}
                onNoteChange={(note) => handleNoteChange(shift, note)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function TeamSchedule() {
  return <TeamGate path="/team/schedule">{<TeamScheduleInner />}</TeamGate>;
}
