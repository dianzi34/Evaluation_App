import type { FC } from 'react';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonAlert,
  useIonToast,
} from '@ionic/react';
import { arrowForward, play, refreshOutline, warning } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchOrganizerCoverage } from '../../api/coverage';
import type { LiveSessionState, MonitorJudgeRow, MonitorSlotState } from '../../api/organizer';
import { organizerApi } from '../../api/organizer';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';
import { useJudgeDropoutMutation } from '../../hooks/useJudgeDropoutMutation';

const DEFAULT_TARGET = 5;

function formatElapsedBrief(ms: number): string {
  if (ms <= 0) return '0m';
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

function formatRemainingBrief(ms: number): string {
  if (ms <= 0) return '0m remaining';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${h}h ${m}m remaining`;
  return `${m}m remaining`;
}

const TIMELINE_TICKS: { label: string; frac: number }[] = [
  { label: '0', frac: 0 },
  { label: '30m', frac: 30 / 180 },
  { label: '1h', frac: 60 / 180 },
  { label: '2h', frac: 120 / 180 },
  { label: '150m', frac: 150 / 180 },
  { label: '3h', frac: 1 },
];

function FloorSessionTimeline({
  live,
  nowMs,
  phase2TriggeredAt,
  stageCallout,
}: {
  live: LiveSessionState | undefined;
  nowMs: number;
  phase2TriggeredAt: string | null | undefined;
  stageCallout: ReactNode;
}) {
  const durationMs = (live?.duration_seconds ?? 10800) * 1000;
  const start = live?.started_at ? Date.parse(live.started_at) : NaN;
  const end = live?.ends_at ? Date.parse(live.ends_at) : NaN;

  let elapsedMs = 0;
  let fillPct = 0;
  if (live?.phase === 'running' && Number.isFinite(start) && Number.isFinite(end)) {
    elapsedMs = Math.max(0, Math.min(durationMs, nowMs - start));
    fillPct = durationMs > 0 ? (elapsedMs / durationMs) * 100 : 0;
  } else if (live?.phase === 'ended') {
    elapsedMs = durationMs;
    fillPct = 100;
  }

  let s2Pct = (90 / 180) * 100;
  const p2 = phase2TriggeredAt ? Date.parse(phase2TriggeredAt) : NaN;
  if (Number.isFinite(start) && Number.isFinite(p2) && p2 >= start && durationMs > 0) {
    s2Pct = Math.min(100, Math.max(0, ((p2 - start) / durationMs) * 100));
  }

  return (
    <div style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 6,
        }}
      >
        <div>
          <span style={{ fontSize: 15, fontWeight: 800, color: '#18181b' }}>{formatElapsedBrief(elapsedMs)}</span>
          <span style={{ fontSize: 11, color: '#a1a1aa', marginLeft: 6 }}>elapsed</span>
        </div>
        <div style={{ flexShrink: 0, textAlign: 'right' }}>{stageCallout}</div>
      </div>
      <div style={{ position: 'relative', marginBottom: 22 }}>
        <div
          style={{
            height: 6,
            borderRadius: 3,
            background: '#e4e4e7',
            overflow: 'visible',
            position: 'relative',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${fillPct}%`,
              borderRadius: 3,
              background: '#2563eb',
              transition: 'width 0.4s linear',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: `${s2Pct}%`,
              top: -10,
              transform: 'translateX(-50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              pointerEvents: 'none',
            }}
            title="Phase 2 trigger time on this clock (or ~1h30 default before first trigger)"
          >
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                color: '#18181b',
                marginBottom: 2,
              }}
            >
              S2
            </span>
            <div style={{ width: 2, height: 14, background: '#18181b', borderRadius: 1 }} />
          </div>
        </div>
        <div style={{ position: 'relative', height: 16, marginTop: 4 }}>
          {TIMELINE_TICKS.map((t) => (
            <span
              key={t.label}
              style={{
                position: 'absolute',
                left: `${t.frac * 100}%`,
                transform: 'translateX(-50%)',
                fontSize: 10,
                color: '#71717a',
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              {t.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function LiveHeadlineStatTile({
  label,
  hint,
  value,
}: {
  label: string;
  hint: string;
  value: number | string;
}) {
  return (
    <div
      style={{
        minWidth: 108,
        flex: '1 1 100px',
        padding: '8px 10px',
        background: '#fafafa',
        borderRadius: 8,
        border: '1px solid #e4e4e7',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 800, color: '#18181b', lineHeight: 1.2 }}>{label}</div>
      <div style={{ fontSize: 9, color: '#71717a', marginTop: 3, lineHeight: 1.25 }}>{hint}</div>
      <div style={{ fontSize: 17, fontWeight: 800, marginTop: 6, color: '#18181b', letterSpacing: '-0.02em' }}>
        {value}
      </div>
    </div>
  );
}

function fmtSummaryInt(n: number | null | undefined): number | string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return n;
}

function PosterHeatCell({
  posterId,
  label,
  title: hoverTitle,
  color,
  selected,
  onClick,
}: {
  posterId: number;
  /** 1-based index in the sorted list shown in the grid (not DB id). */
  label: number;
  title?: string;
  color: 'red' | 'green';
  selected: boolean;
  onClick: () => void;
}) {
  const bg = color === 'green' ? '#16a34a' : '#dc2626';
  return (
    <div
      role="button"
      tabIndex={0}
      title={hoverTitle ?? `DB id ${posterId}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      onClick={onClick}
      style={{
        background: bg,
        borderRadius: 4,
        height: 26,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'rgba(255,255,255,0.96)',
        fontSize: 11,
        fontWeight: 800,
        cursor: 'pointer',
        outline: selected ? '2px solid var(--color-text-primary)' : 'none',
      }}
    >
      {label}
    </div>
  );
}

const ACTIVE_JUDGE_PREVIEW = 6;

function compactJudgeId(displayId: string): string {
  return displayId
    .replace(/^J-PB(\d+)$/, 'JPB$1')
    .replace(/^J-P(\d+)$/, 'JP$1')
    .replace(/^J-B(\d+)$/, 'JB$1')
    .replace(/^J-(\d+)$/, 'J$1');
}

function slotSegmentStyle(state: MonitorSlotState): CSSProperties {
  if (state === 'submitted') return { background: '#16a34a', border: 'none' };
  if (state === 'in_progress') return { background: '#dc2626', border: 'none' };
  return {
    background: '#fff',
    border: '1px solid #d4d4d8',
    boxSizing: 'border-box' as const,
  };
}

function monitorMockCardStyle(): CSSProperties {
  return {
    background: '#fafafa',
    borderRadius: 12,
    border: '1px solid #e4e4e7',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
    padding: '8px 10px',
  };
}

function StatusPill({ status }: { status: MonitorJudgeRow['status'] }) {
  if (status === 'slow') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          padding: '2px 6px',
          borderRadius: 999,
          fontSize: 9,
          fontWeight: 700,
          background: '#ffedd5',
          color: '#9a3412',
          border: '1px solid #fdba74',
          whiteSpace: 'nowrap',
        }}
      >
        Slow
        <IonIcon icon={warning} style={{ fontSize: 11, flexShrink: 0 }} />
      </span>
    );
  }
  if (status === 'assigned') {
    return (
      <span
        style={{
          display: 'inline-block',
          padding: '2px 6px',
          borderRadius: 999,
          fontSize: 9,
          fontWeight: 700,
          background: '#dcfce7',
          color: '#166534',
          border: '1px solid #86efac',
          whiteSpace: 'nowrap',
        }}
      >
        Assigned
      </span>
    );
  }
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 6px',
        borderRadius: 999,
        fontSize: 9,
        fontWeight: 700,
        background: '#f4f4f5',
        color: '#71717a',
        border: '1px solid #e4e4e7',
        whiteSpace: 'nowrap',
      }}
    >
      Not arrived
    </span>
  );
}

function LiveSpeedPanel({
  judges,
  slotColumns,
  attentionCount,
  onRowClick,
}: {
  judges: MonitorJudgeRow[];
  slotColumns: number;
  attentionCount: number;
  onRowClick: (j: MonitorJudgeRow) => void;
}) {
  const gridCols = `minmax(0, 72px) repeat(${slotColumns}, minmax(10px, 1fr)) minmax(30px,auto)`;

  return (
    <div style={{ ...monitorMockCardStyle(), minHeight: '100%', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 800, color: '#18181b', lineHeight: 1.1 }}>Speed</span>
        <span
          style={{
            minWidth: 20,
            height: 20,
            borderRadius: 999,
            background: '#ea580c',
            color: '#fff',
            fontSize: 11,
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 6px',
          }}
        >
          {attentionCount}
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '4px 10px',
          marginBottom: 5,
          fontSize: 9,
          color: '#71717a',
          lineHeight: 1.2,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, border: '1px solid #d4d4d8', background: '#fff', flexShrink: 0 }} />
          Not started
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: '#dc2626', flexShrink: 0 }} />
          In progress
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: '#16a34a', flexShrink: 0 }} />
          Submitted
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 9, color: '#a1a1aa', fontWeight: 600 }}>click row to act</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: gridCols,
            gap: 3,
            alignItems: 'center',
            paddingBottom: 2,
            minHeight: 16,
            borderBottom: '1px solid #d4d4d8',
            fontSize: 8,
            fontWeight: 800,
            color: '#a1a1aa',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
          }}
        >
          <span>Judge</span>
          {Array.from({ length: slotColumns }, (_, i) => (
            <span key={i} style={{ textAlign: 'center' }}>
              {i + 1}
            </span>
          ))}
          <span style={{ textAlign: 'right' }}>%</span>
        </div>
        {judges.length === 0 ? (
          <p style={{ margin: '6px 0 0', fontSize: 11, color: '#a1a1aa' }}>No judges</p>
        ) : (
          judges.map((j) => {
            const slow = j.status === 'slow';
            const slots = j.slot_states ?? [];
            return (
              <div
                key={j.id}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onRowClick(j);
                  }
                }}
                onClick={() => onRowClick(j)}
                style={{
                  display: 'grid',
                  gridTemplateColumns: gridCols,
                  gap: 3,
                  alignItems: 'center',
                  padding: '3px 0',
                  borderBottom: '1px solid #e4e4e7',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0 }}>
                  {slow ? (
                    <>
                      <IonIcon icon={warning} style={{ fontSize: 13, color: '#dc2626', flexShrink: 0 }} />
                      <span style={{ fontWeight: 800, color: '#dc2626', fontSize: 11, lineHeight: 1.1 }}>{compactJudgeId(j.display_id)}</span>
                    </>
                  ) : (
                    <span style={{ fontWeight: 700, color: '#18181b', fontSize: 11, lineHeight: 1.1 }}>{compactJudgeId(j.display_id)}</span>
                  )}
                </div>
                {Array.from({ length: slotColumns }, (_, i) => {
                  const st = slots[i] ?? 'not_started';
                  return (
                    <div
                      key={i}
                      title={st}
                      style={{
                        height: 7,
                        borderRadius: 2,
                        ...slotSegmentStyle(st),
                      }}
                    />
                  );
                })}
                <span style={{ textAlign: 'right', fontSize: 11, fontWeight: 800, color: '#18181b', lineHeight: 1.1 }}>{j.progress_pct ?? 0}%</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function LiveJudgeStatusPanel({
  slow,
  active,
  notArrived,
  onRowClick,
}: {
  slow: MonitorJudgeRow[];
  active: MonitorJudgeRow[];
  notArrived: MonitorJudgeRow[];
  onRowClick: (j: MonitorJudgeRow) => void;
}) {
  const [showAllActive, setShowAllActive] = useState(false);
  const activeShown = showAllActive ? active : active.slice(0, ACTIVE_JUDGE_PREVIEW);
  const gridCols = '10px minmax(56px,1fr) 52px 44px auto';

  const renderRows = (list: MonitorJudgeRow[], showDot: boolean) =>
    list.map((j) => (
      <div
        key={j.id}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onRowClick(j);
          }
        }}
        onClick={() => onRowClick(j)}
        style={{
          display: 'grid',
          gridTemplateColumns: gridCols,
          gap: 4,
          alignItems: 'center',
          padding: '3px 0',
          borderBottom: '1px solid #e4e4e7',
          cursor: 'pointer',
          fontSize: 10,
          lineHeight: 1.15,
        }}
      >
        <span style={{ width: 5, height: 5, borderRadius: 999, background: showDot ? '#2563eb' : 'transparent', flexShrink: 0 }} />
        <span style={{ fontWeight: 700, color: '#18181b' }}>{compactJudgeId(j.display_id)}</span>
        <span style={{ textAlign: 'center', fontWeight: 600, color: '#3f3f46' }}>
          {j.status === 'not_arrived' ? '—' : j.assigned_count}
        </span>
        <span style={{ textAlign: 'center', fontWeight: 600, color: '#3f3f46' }}>
          {j.status === 'not_arrived' ? '—' : j.done_count}
        </span>
        <span style={{ justifySelf: 'end' }}>
          <StatusPill status={j.status} />
        </span>
      </div>
    ));

  const tableHead = (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: gridCols,
        gap: 4,
        alignItems: 'center',
        paddingBottom: 3,
        minHeight: 14,
        borderBottom: '1px solid #d4d4d8',
        fontSize: 8,
        fontWeight: 800,
        color: '#a1a1aa',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        lineHeight: 1.1,
      }}
    >
      <span />
      <span>Judge</span>
      <span style={{ textAlign: 'center' }}>Assigned</span>
      <span style={{ textAlign: 'center' }}>Done</span>
      <span style={{ textAlign: 'right' }}>Status</span>
    </div>
  );

  return (
    <div style={{ ...monitorMockCardStyle(), minHeight: '100%', boxSizing: 'border-box' }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: '#18181b', marginBottom: 6, lineHeight: 1.1 }}>Judge status</div>

      <div style={{ marginBottom: 10 }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: '#ea580c', marginBottom: 3, letterSpacing: '0.02em', lineHeight: 1.2 }}>
          NEEDS ATTENTION · {slow.length}
        </div>
        {tableHead}
        {slow.length === 0 ? (
          <p style={{ margin: '4px 0 0', fontSize: 10, color: '#a1a1aa' }}>None</p>
        ) : (
          renderRows(slow, true)
        )}
      </div>

      <div style={{ marginBottom: 10 }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: '#71717a', marginBottom: 3, letterSpacing: '0.02em', lineHeight: 1.2 }}>
          ACTIVE · {active.length}
        </div>
        {tableHead}
        {active.length === 0 ? (
          <p style={{ margin: '4px 0 0', fontSize: 10, color: '#a1a1aa' }}>None</p>
        ) : (
          <>
            {renderRows(activeShown, false)}
            {active.length > ACTIVE_JUDGE_PREVIEW ? (
              <button
                type="button"
                onClick={() => setShowAllActive((v) => !v)}
                style={{
                  marginTop: 4,
                  border: 'none',
                  background: 'none',
                  padding: 0,
                  fontSize: 10,
                  fontWeight: 700,
                  color: '#2563eb',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                {showAllActive ? 'Show less' : `Show all (${active.length})`}
              </button>
            ) : null}
          </>
        )}
      </div>

      <div>
        <div style={{ fontSize: 10, fontWeight: 800, color: '#a1a1aa', marginBottom: 3, letterSpacing: '0.02em', lineHeight: 1.2 }}>
          NOT ARRIVED · {notArrived.length}
        </div>
        {tableHead}
        {notArrived.length === 0 ? (
          <p style={{ margin: '4px 0 0', fontSize: 10, color: '#a1a1aa' }}>None</p>
        ) : (
          renderRows(notArrived, false)
        )}
      </div>

      <p style={{ margin: '8px 0 0', fontSize: 9, color: '#a1a1aa', lineHeight: 1.35 }}>
        Backup pool judges use the same rows as regular judges. Click a &quot;needs attention&quot; row to mark left (real API).
      </p>
    </div>
  );
}

export const OrganizerMonitor: FC = () => {
  const [present] = useIonToast();
  const [presentAlert] = useIonAlert();
  const queryClient = useQueryClient();
  const dropoutMutation = useJudgeDropoutMutation();
  const [nowTick, setNowTick] = useState(() => Date.now());
  const pollMs = 15_000;
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastContent, setBroadcastContent] = useState('');
  const [broadcastPending, setBroadcastPending] = useState(false);

  const handleBroadcast = () => {
    presentAlert({
      header: 'Send Alert to All Judges',
      inputs: [
        { name: 'title', type: 'text', placeholder: 'Title (e.g. 15 minutes remaining)', value: broadcastTitle },
        { name: 'content', type: 'textarea', placeholder: 'Message content', value: broadcastContent },
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Send',
          handler: async (data: { title: string; content: string }) => {
            if (!data.title?.trim() || !data.content?.trim()) {
              present({ message: 'Title and content are required', duration: 2000, color: 'warning' });
              return false;
            }
            setBroadcastTitle(data.title);
            setBroadcastContent(data.content);
            setBroadcastPending(true);
            try {
              const res = await organizerApi.broadcastMessage(data.title.trim(), data.content.trim());
              present({ message: `Alert sent to ${res.recipient_count} judge(s)`, duration: 3000, color: 'success' });
            } catch {
              present({ message: 'Failed to send alert', duration: 3000, color: 'danger' });
            } finally {
              setBroadcastPending(false);
            }
          },
        },
      ],
    });
  };

  const { data } = useQuery({
    queryKey: ['organizer', 'coverage'],
    queryFn: fetchOrganizerCoverage,
    refetchInterval: pollMs,
  });

  const { data: monitorData } = useQuery({
    queryKey: ['organizer', 'monitor', 'judges'],
    queryFn: organizerApi.getMonitorJudges,
    refetchInterval: pollMs,
  });

  const { data: liveSession } = useQuery({
    queryKey: ['organizer', 'live-session'],
    queryFn: organizerApi.getLiveSession,
    refetchInterval: Math.max(10_000, pollMs),
  });

  const { data: assignmentPhase } = useQuery({
    queryKey: ['organizer', 'assignment-phase'],
    queryFn: organizerApi.getAssignmentPhase,
    refetchInterval: pollMs,
  });

  const triggerPhase2Mutation = useMutation({
    mutationFn: organizerApi.triggerPhase2,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['organizer', 'assignment-phase'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'coverage'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'monitor', 'judges'] });
      const base = res.already_triggered
        ? `Phase 2 already active. ${res.assignments_filled_from_gaps} gap(s) filled this run.`
        : `Phase 2 on: ${res.gaps_inserted_this_call} gap rows queued, ${res.assignments_filled_from_gaps} assignments filled from gaps.`;
      present({ message: base, duration: 4000, color: res.already_triggered ? 'warning' : 'success' });
      if (res.suggest_degrade) {
        present({
          message: 'Capacity may be tight: consider external slot degrade (organizer Degrade action).',
          duration: 5000,
          color: 'warning',
        });
      }
    },
    onError: (err: unknown) => {
      const d = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      present({ message: typeof d === 'string' ? d : 'Phase 2 trigger failed', duration: 3500, color: 'danger' });
    },
  });

  const startLiveMutation = useMutation({
    mutationFn: organizerApi.startLiveSession,
    onSuccess: (body) => {
      queryClient.setQueryData(['organizer', 'live-session'], body);
      if (body.unchanged) {
        present({ message: 'A session is already running.', duration: 2000, color: 'warning' });
      } else {
        present({ message: '3-hour session started.', duration: 2000, color: 'success' });
      }
    },
    onError: (err: unknown) => {
      const d = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      present({ message: typeof d === 'string' ? d : 'Could not start session', duration: 3000, color: 'danger' });
    },
  });

  const resetLiveMutation = useMutation({
    mutationFn: organizerApi.resetLiveSession,
    onSuccess: (body) => {
      queryClient.setQueryData(['organizer', 'live-session'], body);
      present({ message: 'Session clock cleared.', duration: 2000, color: 'medium' });
    },
    onError: (err: unknown) => {
      const d = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      present({ message: typeof d === 'string' ? d : 'Could not reset', duration: 3000, color: 'danger' });
    },
  });

  const { data: evalWindow } = useQuery({
    queryKey: ['evaluation-window'],
    queryFn: organizerApi.getEvaluationWindow,
    refetchInterval: pollMs,
  });

  const updateEvalWindowMutation = useMutation({
    mutationFn: (evaluation_open: boolean) => organizerApi.updateEvaluationWindow(evaluation_open),
    onSuccess: (data) => {
      queryClient.setQueryData(['evaluation-window'], data);
      present({
        message: data.evaluation_open ? 'Scoring window opened.' : 'Scoring window closed.',
        duration: 2000,
        color: 'success',
      });
    },
    onError: (err: unknown) => {
      const d = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      present({ message: typeof d === 'string' ? d : 'Failed to update scoring window', duration: 3000, color: 'danger' });
    },
  });

  useEffect(() => {
    if (liveSession?.phase !== 'running') return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [liveSession?.phase]);

  const [selectedPosterId, setSelectedPosterId] = useState<number | null>(null);

  const postersById = useMemo(() => new Map((data?.posters ?? []).map((p) => [p.poster_id, p])), [data]);

  /** Real DB poster ids (progress/coverage), sorted — do not assume 1..N. */
  const posterListOrdered = useMemo(
    () => [...(data?.posters ?? [])].sort((a, b) => a.poster_id - b.poster_id),
    [data?.posters],
  );
  const posterCount = posterListOrdered.length;

  const judgeIdToDisplay = useMemo(() => {
    const m = new Map<number, string>();
    for (const j of data?.judges ?? []) m.set(j.id, j.display_id);
    return m;
  }, [data]);

  const detailPoster = selectedPosterId != null ? postersById.get(selectedPosterId) ?? null : null;

  const { activeAssigned, notArrived, slow } = useMemo(() => {
    const list = monitorData?.judges ?? [];
    return {
      activeAssigned: list.filter((j) => j.status === 'assigned'),
      notArrived: list.filter((j) => j.status === 'not_arrived'),
      slow: list.filter((j) => j.status === 'slow'),
    };
  }, [monitorData]);

  const slotColumns = monitorData?.meta?.slot_columns ?? 8;

  const speedOrder = useMemo(() => {
    const list = monitorData?.judges ?? [];
    const pri = (s: MonitorJudgeRow['status']) => (s === 'slow' ? 0 : s === 'assigned' ? 1 : 2);
    return [...list].sort((a, b) => pri(a.status) - pri(b.status) || a.id - b.id);
  }, [monitorData]);

  const handleJudgeRowAct = useCallback(
    (j: MonitorJudgeRow) => {
      if (j.status === 'slow' || j.status === 'assigned') {
        presentAlert({
          header: `Mark ${compactJudgeId(j.display_id)} as left?`,
          message: 'Removes unsubmitted assignments → gap pool. Account will be deactivated.',
          buttons: [
            { text: 'Cancel', role: 'cancel' },
            {
              text: 'Mark Left',
              role: 'destructive',
              handler: () => { dropoutMutation.mutate(j.id); },
            },
          ],
        });
      } else {
        present({ message: `${compactJudgeId(j.display_id)} · ${j.name}`, duration: 2200, color: 'medium' });
      }
    },
    [dropoutMutation, present, presentAlert],
  );

  const renderPosterGrid = (type: 'assignment' | 'scoring') => {
    const columns = posterCount === 0 ? 1 : Math.min(12, posterCount);
    return (
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 3 }}>
        {posterListOrdered.map((p, idx) => {
          const pid = p.poster_id;
          const done =
            type === 'assignment' ? p.assigned_judges >= DEFAULT_TARGET : p.submitted_count >= DEFAULT_TARGET;
          return (
            <PosterHeatCell
              key={pid}
              posterId={pid}
              label={idx + 1}
              title={`#${pid} · ${p.title}`}
              color={done ? 'green' : 'red'}
              selected={selectedPosterId === pid}
              onClick={() => setSelectedPosterId(pid)}
            />
          );
        })}
      </div>
    );
  };

  return (
    <IonPage className="hci-organizer-coverage-wrap">
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <BackButton to="/organizer/dashboard" />
          <IonTitle>Live</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="hci-organizer-monitor-content">
        {evalWindow ? (
          <div className="ion-padding" style={{ paddingBottom: 4 }}>
            <IonCard className="ion-margin-bottom" style={{ marginBottom: 8 }}>
              <IonCardHeader>
                <IonCardTitle>Scoring window</IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                <p style={{ fontSize: 13, color: 'var(--ion-color-medium, #666)', marginTop: 0, lineHeight: 1.45 }}>
                  When closed, judges cannot save drafts or submit scores (API returns 403). Re-open if you need to allow
                  late corrections.
                </p>
                <p style={{ marginBottom: 12 }}>
                  <strong>Status:</strong>{' '}
                  {evalWindow.evaluation_open ? 'Open (judges can submit/save)' : 'Closed (no submissions)'}
                </p>
                <IonButton
                  expand="block"
                  color={evalWindow.evaluation_open ? 'warning' : 'success'}
                  disabled={updateEvalWindowMutation.isPending}
                  onClick={() => updateEvalWindowMutation.mutate(!evalWindow.evaluation_open)}
                >
                  {evalWindow.evaluation_open ? 'Close scoring window' : 'Open scoring window'}
                </IonButton>
              </IonCardContent>
            </IonCard>
          </div>
        ) : null}
        <div
          className="hci-monitor-mock-shell"
          style={{
            padding: '10px 16px 12px',
            borderRadius: 0,
            border: 'none',
            borderBottom: '1px solid #e4e4e7',
            background: '#fff',
            boxShadow: 'none',
          }}
          title="Floor clock: 3h visual timer. Stage 1 = check-in assignments; Stage 2 = after Trigger Stage 2."
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <LiveHeadlineStatTile
              label="Total posters"
              hint="count in database (auto)"
              value={fmtSummaryInt(data?.summary?.total_posters)}
            />
            <LiveHeadlineStatTile
              label="Confirmed Judges"
              hint="planned judge headcount (pre-event)"
              value={fmtSummaryInt(data?.summary?.confirmed_external)}
            />
            <LiveHeadlineStatTile
              label="Judge pool"
              hint="active judge accounts (incl. backup)"
              value={fmtSummaryInt(data?.summary?.pool_external_judges)}
            />
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px 12px',
              marginBottom: 12,
            }}
          >
            <div style={{ minWidth: 120, marginRight: 'auto' }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#18181b', lineHeight: 1.2 }}>Live Monitor</div>
              <div
                style={{
                  fontSize: 9,
                  color: '#a1a1aa',
                  letterSpacing: '0.08em',
                  fontWeight: 700,
                  marginTop: 2,
                }}
              >
                REAL DATA
              </div>
            </div>
            <button
              type="button"
              className="hci-monitor-play-btn"
              disabled={startLiveMutation.isPending || liveSession?.phase === 'running'}
              onClick={() => startLiveMutation.mutate()}
            >
              <IonIcon icon={play} style={{ fontSize: 14 }} />
              Play
            </button>
            <button
              type="button"
              className="hci-monitor-trigger-s2"
              disabled={triggerPhase2Mutation.isPending}
              title={
                assignmentPhase?.assignment_phase === 2
                  ? 'Stage 2 already triggered — click to re-run gap fill'
                  : assignmentPhase?.suggest_trigger_phase2
                  ? `Suggested: ${assignmentPhase.suggest_reason}`
                  : assignmentPhase?.suggest_reason ?? ''
              }
              onClick={() => {
                const msg = assignmentPhase?.assignment_phase === 2
                  ? 'Re-run gap fill? Assigns remaining unassigned slots to available judges.'
                  : 'Trigger Stage 2? Builds gap pool from poster slot deficits and runs incremental fill.';
                if (window.confirm(msg)) {
                  triggerPhase2Mutation.mutate();
                }
              }}
            >
              {assignmentPhase?.assignment_phase === 2 ? 'Re-fill Gaps' : 'Trigger Stage 2'}
              <IonIcon icon={arrowForward} style={{ fontSize: 14, marginLeft: 2 }} />
            </button>
            <button
              type="button"
              className="hci-monitor-trigger-s2"
              style={{ background: '#e67e22' }}
              disabled={broadcastPending}
              onClick={handleBroadcast}
            >
              📢 Send Alert
            </button>
            <button
              type="button"
              className="hci-monitor-reset-btn"
              disabled={resetLiveMutation.isPending || liveSession?.phase === 'idle'}
              onClick={() => {
                if (window.confirm('Reset session clock?')) {
                  resetLiveMutation.mutate();
                }
              }}
            >
              <IonIcon icon={refreshOutline} style={{ fontSize: 16 }} />
              Reset
            </button>
            <div style={{ flex: 1, minWidth: 8 }} />
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div
                style={{
                  fontSize: 9,
                  color: '#a1a1aa',
                  letterSpacing: '0.08em',
                  fontWeight: 700,
                }}
              >
                STAGE
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: '#b91c1c', lineHeight: 1.05 }}>
                {assignmentPhase?.assignment_phase ?? 1}
              </div>
            </div>
          </div>

          <FloorSessionTimeline
            live={liveSession}
            nowMs={nowTick}
            phase2TriggeredAt={assignmentPhase?.phase2_triggered_at}
            stageCallout={
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                  justifyContent: 'flex-end',
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    background: assignmentPhase?.assignment_phase === 2 ? '#b45309' : '#ea580c',
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 14, fontWeight: 800, color: '#18181b' }}>
                  Stage {assignmentPhase?.assignment_phase ?? 1}
                </span>
                <span style={{ fontSize: 11, color: '#71717a' }}>
                  {liveSession?.phase === 'running' && liveSession.ends_at
                    ? formatRemainingBrief(Date.parse(liveSession.ends_at) - nowTick)
                    : liveSession?.phase === 'idle'
                      ? 'Start Play for 3h clock'
                      : liveSession?.phase === 'ended'
                        ? 'Session ended'
                        : '—'}
                </span>
              </div>
            }
          />
        </div>

        <div style={{ padding: '12px 16px 16px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(200px, 300px) minmax(200px, 300px)',
              gap: 12,
              alignItems: 'stretch',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, minHeight: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', margin: '0 0 4px' }}>
                    Poster progress heatmaps
                  </h2>
                  <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>
                    {posterCount} posters · target {DEFAULT_TARGET} judges/poster
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--color-text-secondary)' }}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: '#dc2626', display: 'inline-block' }} />
                    Not done
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--color-text-secondary)' }}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: '#16a34a', display: 'inline-block' }} />
                    Done
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
                    Assignment completion
                  </div>
                  {renderPosterGrid('assignment')}
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
                    Scoring completion
                  </div>
                  {renderPosterGrid('scoring')}
                </div>
              </div>

              {/* Poster Scoring Track */}
              {(['judge_slots', 'bpc_judge_slots'] as const).map((slotKey) => {
                const isBpc = slotKey === 'bpc_judge_slots';
                // Dynamic column count: max target across all posters
                const trackCols = Math.max(
                  DEFAULT_TARGET,
                  ...posterListOrdered.map((p) => p.target ?? DEFAULT_TARGET),
                );
                return (
                  <div key={slotKey} style={{ ...monitorMockCardStyle(), marginTop: 10 }}>
                    <span style={{ fontSize: 14, fontWeight: 800, color: '#18181b', lineHeight: 1.1, display: 'block', marginBottom: 6 }}>
                      {isBpc ? 'BPC Scoring Track' : 'Scoring Track'}
                    </span>
                    <div style={{ maxWidth: 560 }}>
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: `42px repeat(${trackCols}, 1fr)`,
                        gap: 2,
                        alignItems: 'center',
                        paddingBottom: 2,
                        borderBottom: '1px solid #d4d4d8',
                        fontSize: 8,
                        fontWeight: 800,
                        color: '#a1a1aa',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}>
                        <span style={{ lineHeight: 1.2, textTransform: 'none', whiteSpace: 'nowrap' }}>Poster<br />ID</span>
                        {Array.from({ length: trackCols }, (_, i) => (
                          <span key={i} style={{ textAlign: 'center' }}>{i + 1}</span>
                        ))}
                      </div>
                      <div style={{ maxHeight: 620, overflowY: 'auto' }}>
                        {posterListOrdered.map((p, idx) => {
                          const slots = (p[slotKey] ?? []) as { display_id: string; submitted: boolean }[];
                          const colCount = p.target ?? trackCols;
                          return (
                            <div key={p.poster_id} style={{
                              display: 'grid',
                              gridTemplateColumns: `42px repeat(${trackCols}, 1fr)`,
                              gap: 2,
                              alignItems: 'center',
                              padding: '4px 0',
                              borderBottom: '1px solid #e4e4e7',
                            }}>
                              <span style={{ fontSize: 10, fontWeight: 700, color: '#18181b' }}>{p.poster_id}</span>
                              {Array.from({ length: trackCols }, (_, i) => {
                                if (i >= colCount) return <div key={i} style={{ height: 14, borderRadius: 2, background: '#fff', border: '1.5px solid #a1a1aa' }} />;
                                const s = slots[i];
                                return s ? (
                                  <div key={i} style={{
                                    height: 14,
                                    borderRadius: 2,
                                    background: s.submitted ? '#16a34a' : '#dc2626',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: 7,
                                    fontWeight: 700,
                                    color: '#fff',
                                    overflow: 'hidden',
                                    whiteSpace: 'nowrap',
                                  }}>
                                    {s.display_id}
                                  </div>
                                ) : (
                                  <div key={i} style={{
                                    height: 14,
                                    borderRadius: 2,
                                    background: '#fff',
                                    border: '1.5px solid #a1a1aa',
                                  }} />
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div style={{ padding: '10px 14px', background: 'var(--color-background-secondary)', borderRadius: 8, fontSize: 12, minHeight: 38, marginTop: 10 }}>
                {detailPoster ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700 }}>Poster {detailPoster.poster_id}</span>
                      <IonBadge color={detailPoster.status === 'complete' ? 'success' : 'danger'}>{detailPoster.title}</IonBadge>
                    </div>

                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>
                        Assignment: <b style={{ color: detailPoster.assigned_judges >= (detailPoster.target ?? DEFAULT_TARGET) ? '#16a34a' : '#C8102E' }}>{detailPoster.assigned_judges}/{detailPoster.target ?? DEFAULT_TARGET}</b>
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>
                        Scoring: submitted <b style={{ color: detailPoster.submitted_count >= (detailPoster.target ?? DEFAULT_TARGET) ? '#16a34a' : '#C8102E' }}>{detailPoster.submitted_count}/{detailPoster.target ?? DEFAULT_TARGET}</b>
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>
                        Pending submissions: {Math.max(0, (detailPoster.target ?? DEFAULT_TARGET) - detailPoster.submitted_count)}
                      </span>
                    </div>

                    <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                      assigned judges: {detailPoster.assigned_judge_ids && detailPoster.assigned_judge_ids.length ? detailPoster.assigned_judge_ids.map((id) => judgeIdToDisplay.get(id) ?? String(id)).join(', ') : 'none'}
                    </div>
                  </div>
                ) : (
                  <span style={{ color: 'var(--color-text-tertiary)' }}>Click a poster to inspect</span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, height: '100%' }}>
              <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
                <LiveSpeedPanel
                  judges={speedOrder}
                  slotColumns={slotColumns}
                  attentionCount={slow.length}
                  onRowClick={handleJudgeRowAct}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, height: '100%' }}>
              <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
                <LiveJudgeStatusPanel
                  slow={slow}
                  active={activeAssigned}
                  notArrived={notArrived}
                  onRowClick={handleJudgeRowAct}
                />
              </div>
            </div>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};
