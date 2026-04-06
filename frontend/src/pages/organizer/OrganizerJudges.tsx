import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonModal,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  useIonToast,
} from '@ionic/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { add, create, search, trash, cloudUpload, refreshOutline, bugOutline, qrCode, exitOutline } from 'ionicons/icons';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useHistory, useLocation } from 'react-router-dom';
import { organizerApi, Judge, type OrganizerAssignmentRow, type GapPoolItem } from '../../api/organizer';
import { useJudgeDropoutMutation } from '../../hooks/useJudgeDropoutMutation';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  available: 'Available',
  assigned: 'Assigned',
};

function accountStatusLabel(status?: string | null): string {
  if (!status) return '-';
  return ACCOUNT_STATUS_LABEL[status] ?? status;
}

function accountStatusColor(status?: string | null): string {
  if (status === 'assigned') return '#2dd36f';
  if (status === 'available') return '#3dc2ff';
  return '#92949c';
}

function canMarkJudgeLeft(j: Judge): boolean {
  return j.judge_presence_status !== 'left';
}

function buildPosterDisplayIndex(assignments: OrganizerAssignmentRow[]): Map<number, number> {
  const ids = [...new Set(assignments.map((a) => a.poster_id))].sort((a, b) => a - b);
  const m = new Map<number, number>();
  ids.forEach((id, i) => m.set(id, i + 1));
  return m;
}

function groupAssignmentsByJudge(rows: OrganizerAssignmentRow[]): Map<number, OrganizerAssignmentRow[]> {
  const m = new Map<number, OrganizerAssignmentRow[]>();
  for (const a of rows) {
    const list = m.get(a.judge_id) ?? [];
    list.push(a);
    m.set(a.judge_id, list);
  }
  for (const [k, list] of m) {
    list.sort((x, y) => x.poster_id - y.poster_id || x.id - y.id);
    m.set(k, list);
  }
  return m;
}

const panelShell: CSSProperties = {
  border: '1px solid #e4e4e7',
  borderRadius: 10,
  background: '#fafafa',
  minWidth: 0,
  flex: '1 1 280px',
};

function JudgePersonalForm({
  judge,
  onSave,
  saving,
}: {
  judge: Judge;
  onSave: (payload: {
    name: string;
    password?: string;
    judge_type: 'external' | 'student' | null;
    is_active: boolean;
    is_available_for_event: boolean;
  }) => void;
  saving: boolean;
}) {
  const [name, setName] = useState(judge.name);
  const [password, setPassword] = useState('');
  const [judgeType, setJudgeType] = useState<'external' | 'student' | ''>(
    judge.judge_type ?? ''
  );
  const [isActive, setIsActive] = useState(judge.is_active);
  const [checkedIn, setCheckedIn] = useState(judge.is_available_for_event ?? false);

  useEffect(() => {
    setName(judge.name);
    setPassword('');
    setJudgeType(judge.judge_type ?? '');
    setIsActive(judge.is_active);
    setCheckedIn(judge.is_available_for_event ?? false);
  }, [judge.id, judge.name, judge.judge_type, judge.is_active, judge.is_available_for_event]);

  return (
    <div>
      <p style={{ fontSize: 12, color: 'var(--ion-color-medium, #666)', marginTop: 0 }}>
        <strong>Email</strong> (read-only): {judge.email}
      </p>
      <IonItem lines="full">
        <IonLabel position="stacked">Name</IonLabel>
        <IonInput value={name} onIonInput={(e) => setName(e.detail.value ?? '')} />
      </IonItem>
      <IonItem lines="full">
        <IonLabel position="stacked">New password</IonLabel>
        <IonInput
          type="password"
          value={password}
          placeholder="Leave blank to keep"
          onIonInput={(e) => setPassword(e.detail.value ?? '')}
        />
      </IonItem>
      <IonItem lines="full">
        <IonLabel position="stacked">Judge type</IonLabel>
        <IonSelect
          value={judgeType}
          placeholder="Not set"
          onIonChange={(e) => setJudgeType((e.detail.value as 'external' | 'student' | '') ?? '')}
        >
          <IonSelectOption value="">Not set</IonSelectOption>
          <IonSelectOption value="external">External</IonSelectOption>
          <IonSelectOption value="student">Student</IonSelectOption>
        </IonSelect>
      </IonItem>
      <IonItem lines="full">
        <IonLabel>Account active</IonLabel>
        <IonCheckbox checked={isActive} onIonChange={(e) => setIsActive(Boolean(e.detail.checked))} />
      </IonItem>
      <IonItem lines="full">
        <IonLabel>Checked in for event</IonLabel>
        <IonCheckbox checked={checkedIn} onIonChange={(e) => setCheckedIn(Boolean(e.detail.checked))} />
      </IonItem>
      <p style={{ fontSize: 12, margin: '8px 0 4px' }}>
        <strong>Account status:</strong>{' '}
        <span style={{ color: accountStatusColor(judge.account_status), fontWeight: 600 }}>
          {accountStatusLabel(judge.account_status)}
        </span>
      </p>
      <p style={{ fontSize: 12, margin: '0 0 12px' }}>
        <strong>Check-in phone:</strong> {judge.checkin_phone || '—'}
      </p>
      <IonButton
        expand="block"
        disabled={saving}
        onClick={() => {
          onSave({
            name: name.trim() || judge.name,
            password: password.trim() || undefined,
            judge_type: judgeType === '' ? null : judgeType,
            is_active: isActive,
            is_available_for_event: checkedIn,
          });
        }}
      >
        {saving ? 'Saving…' : 'Save personal info'}
      </IonButton>
    </div>
  );
}

export const OrganizerJudges: React.FC = () => {
  const history = useHistory();
  const location = useLocation<{ focusJudgeLeave?: boolean }>();
  const incidentAnchorRef = useRef<HTMLDivElement | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [judgeTypeFilter, setJudgeTypeFilter] = useState<string>('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedJudge, setSelectedJudge] = useState<Judge | null>(null);
  const [formData, setFormData] = useState({
    email: '',
    name: '',
    password: '',
    judge_type: 'external' as 'external' | 'student',
  });
  const [editFormData, setEditFormData] = useState({
    name: '',
    password: '',
    judge_type: 'external' as 'external' | 'student' | null,
    is_active: true,
    is_available_for_event: false,
  });
  const [csvFile, setCsvFile] = useState<File | null>(null);
  /** Per judge: which panels are expanded (default both true). */
  const [panelExpanded, setPanelExpanded] = useState<
    Record<number, { personal?: boolean; assignments?: boolean }>
  >({});
  const [showActivateModal, setShowActivateModal] = useState(false);
  const [activateResult, setActivateResult] = useState<{ qr_url: string; judge_name: string } | null>(null);
  const [present] = useIonToast();
  const [dragOverJudgeId, setDragOverJudgeId] = useState<number | null>(null);
  const [gapSelections, setGapSelections] = useState<Record<number, number>>({});
  const queryClient = useQueryClient();
  const judgeLeaveMutation = useJudgeDropoutMutation();

  const regenerateQrMutation = useMutation({
    mutationFn: (judgeId: number) => organizerApi.regenerateQr(judgeId),
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      setActivateResult({ qr_url: data.qr_url, judge_name: data.judge_name });
      setShowActivateModal(true);
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to regenerate QR', duration: 3000, color: 'danger' });
    },
  });

  const leaveMutation = useMutation({
    mutationFn: (judgeId: number) => organizerApi.judgeLeave(judgeId),
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'gap-pool'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      present({
        message: `Judge removed. ${data.gaps_added} gap(s) released, ${data.assignments_filled_from_gaps} refilled.`,
        duration: 4000,
        color: 'warning',
      });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to mark judge as left', duration: 3000, color: 'danger' });
    },
  });

  const assignFromGapMutation = useMutation({
    mutationFn: ({ gapId, judgeId }: { gapId: number; judgeId: number }) =>
      organizerApi.assignFromGapPool(gapId, judgeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizer', 'gap-pool'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      present({ message: 'Assigned from gap pool', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({
        message: error.response?.data?.detail || 'Assignment failed',
        duration: 3000,
        color: 'danger',
      });
    },
  });

  const searchKey = searchTerm ?? '';
  const typeKey = judgeTypeFilter ?? '';

  const {
    data: judgesData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['judges', searchKey, typeKey],
    queryFn: () => organizerApi.getJudges(searchKey || undefined, typeKey || undefined),
  });
  const judges = judgesData ?? [];

  const {
    data: assignmentsData,
    isLoading: assignmentsLoading,
    refetch: refetchAssignments,
  } = useQuery({
    queryKey: ['organizer', 'assignments'],
    queryFn: () => organizerApi.getAssignments(),
  });

  const {
    data: gapPoolData,
    isLoading: gapPoolLoading,
    refetch: refetchGapPool,
  } = useQuery({
    queryKey: ['organizer', 'gap-pool'],
    queryFn: () => organizerApi.getGapPool(),
  });
  const gapPool = gapPoolData ?? [];
  const allAssignments = assignmentsData ?? [];

  const posterDisplayIndex = useMemo(() => buildPosterDisplayIndex(allAssignments), [allAssignments]);
  const assignmentsByJudge = useMemo(() => groupAssignmentsByJudge(allAssignments), [allAssignments]);

  const isPersonalOpen = (judgeId: number) => panelExpanded[judgeId]?.personal !== false;
  const isAssignmentsOpen = (judgeId: number) => panelExpanded[judgeId]?.assignments !== false;

  const togglePersonal = (judgeId: number) => {
    setPanelExpanded((prev) => {
      const cur = prev[judgeId]?.personal !== false;
      return { ...prev, [judgeId]: { ...prev[judgeId], personal: !cur } };
    });
  };

  const toggleAssignmentsPanel = (judgeId: number) => {
    setPanelExpanded((prev) => {
      const cur = prev[judgeId]?.assignments !== false;
      return { ...prev, [judgeId]: { ...prev[judgeId], assignments: !cur } };
    });
  };

  useEffect(() => {
    if (location.state?.focusJudgeLeave && incidentAnchorRef.current) {
      incidentAnchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replace({ pathname: '/organizer/judges', state: {} });
    }
  }, [location.state, history]);

  const createMutation = useMutation({
    mutationFn: organizerApi.createJudge,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'assignments'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      setShowAddModal(false);
      setFormData({ email: '', name: '', password: '', judge_type: 'external' });
      present({ message: 'Judge created successfully', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to create judge', duration: 3000, color: 'danger' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => organizerApi.updateJudge(id, data),
    onSuccess: async (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'assignments'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      if (selectedJudge && selectedJudge.id === variables.id) {
        setShowEditModal(false);
        setSelectedJudge(null);
        setEditFormData({ name: '', password: '', judge_type: null, is_active: true, is_available_for_event: false });
      }
      present({ message: 'Judge updated successfully', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to update judge', duration: 3000, color: 'danger' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: organizerApi.deleteJudge,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'assignments'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      present({ message: 'Judge deleted successfully', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to delete judge', duration: 3000, color: 'danger' });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: organizerApi.uploadJudgesCSV,
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      queryClient.invalidateQueries({ queryKey: ['organizer', 'assignments'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      setShowUploadModal(false);
      setCsvFile(null);
      const errCount = Array.isArray(data.errors) ? data.errors.length : 0;
      let message = `Successfully imported ${data.imported} judge(s)`;
      if (errCount > 0) {
        const first = data.errors![0];
        const rowMsg = first?.row != null ? `Row ${first.row}: ` : '';
        const msg = (first?.message ?? '') || 'Error';
        message += `. ${errCount} row(s) had errors. First: ${rowMsg}${msg}`;
        if (errCount > 1) message += ` (+${errCount - 1} more)`;
      }
      present({ message, duration: 5000, color: errCount > 0 ? 'warning' : 'success' });
    },
    onError: (error: any) => {
      const d = error.response?.data?.detail;
      let message = 'Failed to upload CSV';
      if (typeof d === 'string') message = d;
      else if (Array.isArray(d) && d.length) message = d[0]?.msg ?? d[0]?.message ?? String(d[0]);
      else if (error.message) message = error.message;
      present({ message, duration: 3000, color: 'danger' });
    },
  });

  const regenerateQrMutation = useMutation({
    mutationFn: (judgeId: number) => organizerApi.regenerateQr(judgeId),
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      setActivateResult({ qr_url: data.qr_url, judge_name: data.judge_name });
      setShowActivateModal(true);
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to regenerate QR', duration: 3000, color: 'danger' });
    },
  });

  const leaveMutation = useMutation({
    mutationFn: (judgeId: number) => organizerApi.judgeLeave(judgeId),
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      present({
        message: `Judge removed. ${data.gaps_added} gap(s) released, ${data.assignments_filled_from_gaps} refilled.`,
        duration: 4000,
        color: 'warning',
      });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to mark judge as left', duration: 3000, color: 'danger' });
    },
  });

  const handleAdd = () => {
    setFormData({ email: '', name: '', password: '', judge_type: 'external' });
    setShowAddModal(true);
  };

  const handleEdit = (judge: Judge) => {
    setSelectedJudge(judge);
    setEditFormData({
      name: judge.name,
      password: '',
      judge_type: judge.judge_type || null,
      is_active: judge.is_active,
      is_available_for_event: judge.is_available_for_event ?? false,
    });
    setShowEditModal(true);
  };

  const handleDelete = (judge: Judge) => {
    if (window.confirm(`Are you sure you want to delete judge "${judge.name}"?`)) {
      deleteMutation.mutate(judge.id);
    }
  };

  const handleMarkJudgeLeft = (judge: Judge, afterSuccess?: () => void) => {
    const ok = window.confirm(
      `Mark "${judge.name}" as left mid-event?\n\n` +
        '• Finished scores stay saved\n' +
        '• Unfinished assignments → gap pool\n' +
        '• Account set inactive; check-in cleared\n' +
        '• System tries to refill gaps from other judges\n\n' +
        'Continue?'
    );
    if (!ok) return;
    judgeLeaveMutation.mutate(judge.id, {
      onSuccess: () => {
        afterSuccess?.();
      },
    });
  };

  const handleRegenerateQr = (judge: Judge) => {
    if (window.confirm(`Regenerate QR for "${judge.name}"?\n\nUse this if the judge lost their QR code or someone needs to take over this account.\n\nThe old QR will be immediately invalidated.`)) {
      regenerateQrMutation.mutate(judge.id);
    }
  };

  const handleLeave = (judge: Judge) => {
    if (window.confirm(`Mark "${judge.name}" as left?\n\nTheir unsubmitted poster assignments will be released back to the gap pool for other judges to cover.`)) {
      leaveMutation.mutate(judge.id);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedJudge) {
      const updateData: any = {};
      if (editFormData.name) updateData.name = editFormData.name;
      if (editFormData.password) updateData.password = editFormData.password;
      if (editFormData.judge_type !== null) updateData.judge_type = editFormData.judge_type;
      updateData.is_active = editFormData.is_active;
      updateData.is_available_for_event = editFormData.is_available_for_event;
      updateMutation.mutate({ id: selectedJudge.id, data: updateData });
    } else {
      createMutation.mutate({
        email: formData.email,
        name: formData.name,
        password: formData.password,
        role: 'judge',
        judge_type: formData.judge_type,
      });
    }
  };

  const handleUpload = () => {
    if (!csvFile) {
      present({ message: 'Please select a CSV file', duration: 2000, color: 'warning' });
      return;
    }
    uploadMutation.mutate(csvFile);
  };

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <BackButton to="/organizer/dashboard" />
          <IonTitle>Manage Judges</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {/* Search and Filter */}
        <div className="space-y-4 mb-4">
          <IonItem>
            <IonIcon icon={search} slot="start" />
            <IonInput
              placeholder="Search by name or email"
              value={searchTerm}
              onIonInput={(e) => setSearchTerm(e.detail.value!)}
            />
          </IonItem>
          <IonItem>
            <IonLabel>Judge Type</IonLabel>
            <IonSelect
              value={judgeTypeFilter}
              placeholder="All Types"
              onIonChange={(e) => setJudgeTypeFilter(e.detail.value)}
            >
              <IonSelectOption value="">All Types</IonSelectOption>
              <IonSelectOption value="external">External</IonSelectOption>
              <IonSelectOption value="student">Student</IonSelectOption>
            </IonSelect>
          </IonItem>
        </div>

        {/* Incident: anchor for dashboard / assignments deep-link */}
        <div ref={incidentAnchorRef} id="judge-leave-tools" className="mb-4">
          <details
            style={{
              border: '1px solid var(--ion-color-warning-shade, #e0ac08)',
              borderRadius: 8,
              padding: '8px 12px',
              background: 'var(--ion-color-light, #f4f5f8)',
            }}
          >
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
              Judge left mid-event (gap pool)
            </summary>
            <p style={{ fontSize: 13, color: 'var(--ion-color-medium, #666)', margin: '10px 0 0' }}>
              Use <strong>Mark left (gap pool)</strong> on a judge card (or in Edit). Unfinished work is released to the
              gap pool; submitted scores are kept. Calling again after the judge is already marked left has no effect.
            </p>
          </details>
        </div>

        {/* Action Buttons */}

        <div className="flex flex-wrap gap-2 mb-4">
          <IonButton expand="block" onClick={handleAdd}>
            <IonIcon icon={add} slot="start" />
            Add New Judge
          </IonButton>
          <IonButton expand="block" color="secondary" onClick={() => setShowUploadModal(true)}>
            <IonIcon icon={cloudUpload} slot="start" />
            Upload CSV
          </IonButton>
          <IonButton
            expand="block"
            fill="outline"
            onClick={() => {
              void refetch();
              void refetchAssignments();
              void refetchGapPool();
            }}
            disabled={isLoading}
          >
            <IonIcon icon={refreshOutline} slot="start" />
            Refresh list & assignments
          </IonButton>
        </div>

        {/* Gap Pool Panel */}
        <details
          style={{
            border: '1px solid #fbbf24',
            borderRadius: 8,
            marginBottom: 16,
            background: '#fffbeb',
            overflow: 'hidden',
          }}
          open={gapPool.length > 0}
        >
          <summary
            style={{
              cursor: 'pointer',
              padding: '10px 14px',
              fontWeight: 600,
              fontSize: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              listStyle: 'none',
            }}
          >
            <span
              style={{
                background: gapPool.length > 0 ? '#f59e0b' : '#d1d5db',
                color: '#fff',
                borderRadius: 10,
                padding: '1px 8px',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {gapPoolLoading ? '…' : gapPool.length}
            </span>
            Gap Pool — unassigned poster slots
          </summary>
          <div style={{ padding: '8px 14px 14px' }}>
            {gapPoolLoading ? (
              <p style={{ fontSize: 13, color: '#666', margin: 0 }}>Loading…</p>
            ) : gapPool.length === 0 ? (
              <p style={{ fontSize: 13, color: '#6b7280', margin: 0 }}>No unassigned slots — gap pool is empty.</p>
            ) : (
              <>
                {(['external', 'student'] as const).map((track) => {
                  const items = gapPool.filter((g) => g.slot_type === track);
                  if (items.length === 0) return null;
                  const eligibleJudges = judges.filter((j) => j.judge_type === track);
                  return (
                    <div key={track} style={{ marginBottom: 12 }}>
                      <p style={{ fontSize: 12, fontWeight: 700, margin: '0 0 6px', textTransform: 'uppercase', color: '#78350f' }}>
                        {track} ({items.length})
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {items.map((g) => {
                          const selectedJudgeId = gapSelections[g.id];
                          const isPending = assignFromGapMutation.isPending;
                          return (
                            <div
                              key={g.id}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.setData('gapId', String(g.id));
                                e.dataTransfer.setData('slotType', g.slot_type);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 10px',
                                borderRadius: 6,
                                background: g.status === 'free' ? '#fef9c3' : '#e0e7ff',
                                border: `1px solid ${g.status === 'free' ? '#fcd34d' : '#a5b4fc'}`,
                                cursor: 'grab',
                              }}
                            >
                              {/* Poster info */}
                              <span style={{ fontSize: 12, fontWeight: 600, minWidth: 0, flex: '0 0 auto', color: '#78350f' }}>
                                #{g.poster_id}
                              </span>
                              <span style={{ fontSize: 12, flex: '1 1 0', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {g.poster_title}
                              </span>
                              {/* Judge selector */}
                              <select
                                value={selectedJudgeId ?? ''}
                                onChange={(e) =>
                                  setGapSelections((prev) => ({ ...prev, [g.id]: Number(e.target.value) }))
                                }
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  fontSize: 12,
                                  padding: '2px 4px',
                                  borderRadius: 4,
                                  border: '1px solid #d1d5db',
                                  background: '#fff',
                                  flex: '0 0 auto',
                                  maxWidth: 160,
                                }}
                              >
                                <option value="">— assign to —</option>
                                {eligibleJudges.map((j) => (
                                  <option key={j.id} value={j.id}>
                                    {j.name}
                                  </option>
                                ))}
                              </select>
                              {/* Assign button */}
                              <button
                                disabled={!selectedJudgeId || isPending}
                                onClick={() => {
                                  if (!selectedJudgeId) return;
                                  assignFromGapMutation.mutate(
                                    { gapId: g.id, judgeId: selectedJudgeId },
                                    {
                                      onSuccess: () =>
                                        setGapSelections((prev) => {
                                          const next = { ...prev };
                                          delete next[g.id];
                                          return next;
                                        }),
                                    }
                                  );
                                }}
                                style={{
                                  fontSize: 12,
                                  padding: '3px 10px',
                                  borderRadius: 4,
                                  border: 'none',
                                  background: selectedJudgeId ? '#f59e0b' : '#e5e7eb',
                                  color: selectedJudgeId ? '#fff' : '#9ca3af',
                                  cursor: selectedJudgeId ? 'pointer' : 'not-allowed',
                                  fontWeight: 600,
                                  flex: '0 0 auto',
                                }}
                              >
                                Assign
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </details>

        {/* Total count */}
        <p className="text-gray-600 mb-2">
          Total: {isLoading ? '—' : judges.length} judge{judges.length === 1 ? '' : 's'}
        </p>

        {/* Judge List — use a plain stack; IonList is for IonItem rows and can hide nested cards on some builds */}
        {isLoading ? (
          <p>Loading judges...</p>
        ) : judges && judges.length > 0 ? (
          <div className="space-y-4">
            <IonCard color="warning">
              <IonCardContent style={{ paddingTop: 12, paddingBottom: 12 }}>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>
                  <strong>Judge left mid-event?</strong> Each judge card has a full-width orange button:{' '}
                  <strong>Mark left → gap pool</strong> (also inside <strong>Edit</strong>). Submitted scores stay;
                  unfinished work goes to the gap pool.
                </p>
              </IonCardContent>
            </IonCard>
            {judges.map((judge) => {
              return (
                <IonCard
                  key={judge.id}
                  onDragOver={(e) => {
                    const slotType = e.dataTransfer.types.includes('slottype')
                      ? e.dataTransfer.getData('slottype')
                      : null;
                    // allow drop only for matching judge_type (checked on drop)
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDragOverJudgeId(judge.id);
                  }}
                  onDragLeave={() => setDragOverJudgeId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverJudgeId(null);
                    const gapId = Number(e.dataTransfer.getData('gapId'));
                    const slotType = e.dataTransfer.getData('slotType');
                    if (!gapId) return;
                    if (slotType && judge.judge_type && slotType !== judge.judge_type) {
                      present({
                        message: `Cannot assign: gap slot is '${slotType}' but judge is '${judge.judge_type}'`,
                        duration: 3000,
                        color: 'warning',
                      });
                      return;
                    }
                    assignFromGapMutation.mutate({ gapId, judgeId: judge.id });
                  }}
                  style={
                    dragOverJudgeId === judge.id
                      ? { outline: '2px solid #f59e0b', boxShadow: '0 0 0 4px #fde68a' }
                      : undefined
                  }
                >
                  <IonCardHeader>
                    <IonCardTitle>
                      {judge.name}
                      {judge.judge_role === 'backup' && (
                        <span style={{ marginLeft: 8, fontSize: 12, background: '#ffc409', color: '#000', padding: '2px 6px', borderRadius: 4 }}>
                          Backup
                        </span>
                      )}
                      {judge.judge_presence_status === 'left' && (
                        <span style={{ marginLeft: 8, fontSize: 12, background: '#92949c', color: '#fff', padding: '2px 6px', borderRadius: 4 }}>
                          Left event
                        </span>
                      )}
                    </IonCardTitle>
                  </IonCardHeader>
                  <IonCardContent>
                    <p><strong>Email:</strong> {judge.email}</p>
                    <p><strong>Type:</strong> {judge.judge_type || 'Not set'}</p>
                    <p><strong>Status:</strong> {judge.is_active ? 'Active' : 'Inactive'}</p>
                    <p>
                      <strong>Account Status: </strong>
                      <span style={{ color: accountStatusColor(judge.account_status), fontWeight: 600 }}>
                        {accountStatusLabel(judge.account_status)}
                      </span>
                    </p>
                    <p><strong>Check-in Phone: </strong>{judge.checkin_phone || '-'}</p>
                    <p><strong>Personal Email: </strong>{judge.checkin_personal_email || '-'}</p>

                    {/* Assignments panel */}
                    <div style={{ marginTop: 12, border: '1px solid #e4e4e7', borderRadius: 8, overflow: 'hidden' }}>
                      <button
                        onClick={() => toggleAssignmentsPanel(judge.id)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 12px',
                          background: '#f4f5f8',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        <span>Assigned Posters ({(assignmentsByJudge.get(judge.id) ?? []).length})</span>
                        <span>{isAssignmentsOpen(judge.id) ? '▲' : '▼'}</span>
                      </button>
                      {isAssignmentsOpen(judge.id) && (
                        <div style={{ padding: '10px 12px' }}>
                          {assignmentsLoading ? (
                            <p style={{ fontSize: 12, color: '#666', margin: 0 }}>Loading…</p>
                          ) : (assignmentsByJudge.get(judge.id) ?? []).length === 0 ? (
                            <p style={{ fontSize: 12, color: '#999', margin: 0 }}>No assignments yet</p>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {(assignmentsByJudge.get(judge.id) ?? []).map((a) => (
                                <span
                                  key={a.id}
                                  style={{
                                    fontSize: 12,
                                    padding: '3px 8px',
                                    borderRadius: 4,
                                    background: a.is_confirmed ? '#d1fae5' : '#fef9c3',
                                    color: a.is_confirmed ? '#065f46' : '#854d0e',
                                    border: `1px solid ${a.is_confirmed ? '#6ee7b7' : '#fde68a'}`,
                                  }}
                                >
                                  Poster #{posterDisplayIndex.get(a.poster_id) ?? a.poster_id}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2 mt-2" style={{ flexWrap: 'wrap' }}>
                      <IonButton size="small" fill="outline" onClick={() => handleEdit(judge)}>
                        <IonIcon icon={create} slot="start" />
                        Edit
                      </IonButton>
                      <IonButton size="small" color="danger" fill="outline" onClick={() => handleDelete(judge)}>
                        <IonIcon icon={trash} slot="start" />
                        Delete
                      </IonButton>
                      {judge.account_status === 'assigned' && (
                        <IonButton
                          size="small"
                          color="secondary"
                          onClick={() => handleRegenerateQr(judge)}
                          disabled={regenerateQrMutation.isPending}
                        >
                          <IonIcon icon={qrCode} slot="start" />
                          Regenerate QR
                        </IonButton>
                      )}
                      {judge.account_status === 'assigned' && (
                        <IonButton
                          size="small"
                          color="medium"
                          onClick={() => handleLeave(judge)}
                          disabled={leaveMutation.isPending}
                        >
                          <IonIcon icon={exitOutline} slot="start" />
                          Judge Left
                        </IonButton>
                      )}
                    </div>
                  </IonCardContent>
                </IonCard>
              );
            })}
          </div>
        ) : (
          <IonCard>
            <IonCardContent>
              {isError && (
                <p className="text-center text-red-600 mb-2">
                  {error instanceof Error ? error.message : 'Failed to load'}
                </p>
              )}
              <p className="text-center text-gray-500">No judges found</p>
              {isError && (
                <IonButton expand="block" onClick={() => refetch()} className="mt-2">
                  Retry
                </IonButton>
              )}
            </IonCardContent>
          </IonCard>
        )}

        {/* Add Modal */}
        <IonModal isOpen={showAddModal} onDidDismiss={() => setShowAddModal(false)}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Add New Judge</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setShowAddModal(false)}>Close</IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <form onSubmit={handleSubmit}>
              <IonItem>
                <IonLabel position="stacked">Email *</IonLabel>
                <IonInput type="email" value={formData.email} onIonInput={(e) => setFormData({ ...formData, email: e.detail.value! })} required />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Name *</IonLabel>
                <IonInput value={formData.name} onIonInput={(e) => setFormData({ ...formData, name: e.detail.value! })} required />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Password *</IonLabel>
                <IonInput type="password" value={formData.password} onIonInput={(e) => setFormData({ ...formData, password: e.detail.value! })} required />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Judge Type *</IonLabel>
                <IonSelect value={formData.judge_type} onIonChange={(e) => setFormData({ ...formData, judge_type: e.detail.value })} required>
                  <IonSelectOption value="external">External</IonSelectOption>
                  <IonSelectOption value="student">Student</IonSelectOption>
                </IonSelect>
              </IonItem>
              <IonButton expand="block" type="submit" disabled={createMutation.isPending} className="mt-4">
                {createMutation.isPending ? 'Creating...' : 'Create Judge'}
              </IonButton>
            </form>
          </IonContent>
        </IonModal>

        {/* Edit Modal */}
        <IonModal isOpen={showEditModal} onDidDismiss={() => setShowEditModal(false)}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Edit Judge</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setShowEditModal(false)}>Close</IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <form onSubmit={handleSubmit}>
              <IonItem>
                <IonLabel position="stacked">Name</IonLabel>
                <IonInput value={editFormData.name} onIonInput={(e) => setEditFormData({ ...editFormData, name: e.detail.value! })} />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">New Password (leave blank to keep current)</IonLabel>
                <IonInput type="password" value={editFormData.password} onIonInput={(e) => setEditFormData({ ...editFormData, password: e.detail.value! })} placeholder="Leave blank to keep current password" />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Judge Type</IonLabel>
                <IonSelect value={editFormData.judge_type || ''} onIonChange={(e) => setEditFormData({ ...editFormData, judge_type: e.detail.value || null })}>
                  <IonSelectOption value="">Not set</IonSelectOption>
                  <IonSelectOption value="external">External</IonSelectOption>
                  <IonSelectOption value="student">Student</IonSelectOption>
                </IonSelect>
              </IonItem>
              <IonItem>
                <IonLabel>Active</IonLabel>
                <IonCheckbox checked={editFormData.is_active} onIonChange={(e) => setEditFormData({ ...editFormData, is_active: e.detail.checked })} />
              </IonItem>
              <IonItem>
                <IonLabel>Checked in for event</IonLabel>
                <IonCheckbox checked={editFormData.is_available_for_event} onIonChange={(e) => setEditFormData({ ...editFormData, is_available_for_event: e.detail.checked })} />
              </IonItem>
              {selectedJudge && (
                <div className="ion-margin-top ion-padding-top" style={{ borderTop: '1px solid var(--ion-color-light-shade, #d7d8da)' }}>
                  <p style={{ fontSize: 12, color: 'var(--ion-color-medium, #666)', marginTop: 0 }}>
                    Incident: mark this judge as left — unfinished assignments go to the gap pool; account deactivated.
                  </p>
                  <IonButton
                    expand="block"
                    color="warning"
                    fill="outline"
                    type="button"
                    disabled={judgeLeaveMutation.isPending || !canMarkJudgeLeft(selectedJudge)}
                    onClick={() =>
                      handleMarkJudgeLeft(selectedJudge, () => {
                        setShowEditModal(false);
                        setSelectedJudge(null);
                      })
                    }
                  >
                    <IonIcon icon={bugOutline} slot="start" />
                    Mark left → gap pool
                  </IonButton>
                </div>
              )}
              <IonButton expand="block" type="submit" disabled={updateMutation.isPending} className="mt-4">
                {updateMutation.isPending ? 'Updating...' : 'Update Judge'}
              </IonButton>
            </form>
          </IonContent>
        </IonModal>

        {/* Activate / Regenerate QR Modal */}
        <IonModal isOpen={showActivateModal} onDidDismiss={() => { setShowActivateModal(false); setActivateResult(null); }}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Judge QR Code</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => { setShowActivateModal(false); setActivateResult(null); }}>Close</IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            {activateResult && (
              <div style={{ textAlign: 'center', paddingTop: 32 }}>
                <h2>Hello, {activateResult.judge_name}!</h2>
                <p style={{ color: '#666' }}>Please scan the QR code below to log in</p>
                <div style={{ display: 'inline-block', padding: 16, background: '#fff', borderRadius: 12, boxShadow: '0 2px 12px rgba(0,0,0,0.12)', marginTop: 16 }}>
                  <QRCodeSVG value={`${window.location.origin}${activateResult.qr_url}`} size={240} />
                </div>
                <p style={{ marginTop: 16, fontSize: 12, color: '#999', wordBreak: 'break-all', padding: '0 16px' }}>
                  {`${window.location.origin}${activateResult.qr_url}`}
                </p>
              </div>
            )}
          </IonContent>
        </IonModal>

        {/* Upload CSV Modal */}
        <IonModal isOpen={showUploadModal} onDidDismiss={() => setShowUploadModal(false)}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Upload Judges CSV</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setShowUploadModal(false)}>Close</IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonItem>
              <IonLabel position="stacked">CSV File</IonLabel>
              <input type="file" accept=".csv" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} style={{ marginTop: '8px' }} />
            </IonItem>
            {csvFile && <p className="mt-2">Selected: {csvFile.name}</p>}
            <IonButton expand="block" onClick={handleUpload} disabled={!csvFile || uploadMutation.isPending} className="mt-4">
              {uploadMutation.isPending ? 'Uploading...' : 'Upload CSV'}
            </IonButton>
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
};
