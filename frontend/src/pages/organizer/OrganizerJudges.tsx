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
  IonList,
  IonModal,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  useIonToast,
} from '@ionic/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { add, create, search, trash, cloudUpload, refreshOutline, flash, qrCode, exitOutline } from 'ionicons/icons';
import { useState } from 'react';
import { organizerApi, Judge } from '../../api/organizer';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  available: 'Available',
  standby: 'Standby',
  assigned: 'Assigned',
  disabled: 'Disabled',
};

function accountStatusLabel(status?: string | null): string {
  if (!status) return '-';
  return ACCOUNT_STATUS_LABEL[status] ?? status;
}

function accountStatusColor(status?: string | null): string {
  if (status === 'assigned') return '#2dd36f';
  if (status === 'available') return '#3dc2ff';
  if (status === 'standby') return '#ffc409';
  if (status === 'disabled') return '#eb445a';
  return '#92949c';
}

export const OrganizerJudges: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [judgeTypeFilter, setJudgeTypeFilter] = useState<string>('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showActivateModal, setShowActivateModal] = useState(false);
  const [activateResult, setActivateResult] = useState<{ qr_url: string; judge_name: string } | null>(null);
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
  const [present] = useIonToast();
  const queryClient = useQueryClient();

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

  const createMutation = useMutation({
    mutationFn: organizerApi.createJudge,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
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
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      setShowEditModal(false);
      setSelectedJudge(null);
      setEditFormData({ name: '', password: '', judge_type: null, is_active: true, is_available_for_event: false });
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

  const activateMutation = useMutation({
    mutationFn: (judgeId: number) => organizerApi.activateJudge(judgeId),
    onSuccess: async (data, judgeId) => {
      queryClient.invalidateQueries({ queryKey: ['judges'] });
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      const judge = judges.find((j) => j.id === judgeId);
      setActivateResult({ qr_url: data.qr_url, judge_name: judge?.name ?? `Judge #${judgeId}` });
      setShowActivateModal(true);
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Activation failed', duration: 3000, color: 'danger' });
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

  const handleActivate = (judge: Judge) => {
    if (window.confirm(`Activate backup judge "${judge.name}"? This will invalidate their old QR code and generate a new one.`)) {
      activateMutation.mutate(judge.id);
    }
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

  const activateQrFullUrl = activateResult
    ? `${window.location.origin}${activateResult.qr_url}`
    : '';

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
          <IonButton expand="block" fill="outline" onClick={() => refetch()} disabled={isLoading}>
            <IonIcon icon={refreshOutline} slot="start" />
            Refresh List
          </IonButton>
        </div>

        {/* Total count */}
        <p className="text-gray-600 mb-2">
          Total: {isLoading ? '—' : judges.length} judge{judges.length === 1 ? '' : 's'}
        </p>

        {/* Judge List */}
        {isLoading ? (
          <p>Loading judges...</p>
        ) : judges && judges.length > 0 ? (
          <IonList>
            {judges.map((judge) => {
              const isBackupNotAssigned =
                judge.judge_role === 'backup' && judge.account_status !== 'assigned';
              return (
                <IonCard key={judge.id}>
                  <IonCardHeader>
                    <IonCardTitle>
                      {judge.name}
                      {judge.judge_role === 'backup' && (
                        <span style={{ marginLeft: 8, fontSize: 12, background: '#ffc409', color: '#000', padding: '2px 6px', borderRadius: 4 }}>
                          Backup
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
                    <div className="flex gap-2 mt-4" style={{ flexWrap: 'wrap' }}>
                      <IonButton size="small" onClick={() => handleEdit(judge)}>
                        <IonIcon icon={create} slot="start" />
                        Edit
                      </IonButton>
                      <IonButton size="small" color="danger" onClick={() => handleDelete(judge)}>
                        <IonIcon icon={trash} slot="start" />
                        Delete
                      </IonButton>
                      {isBackupNotAssigned && (
                        <IonButton
                          size="small"
                          color="warning"
                          onClick={() => handleActivate(judge)}
                          disabled={activateMutation.isPending}
                        >
                          <IonIcon icon={flash} slot="start" />
                          Activate
                        </IonButton>
                      )}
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
          </IonList>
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
              <IonButton expand="block" type="submit" disabled={updateMutation.isPending} className="mt-4">
                {updateMutation.isPending ? 'Updating...' : 'Update Judge'}
              </IonButton>
            </form>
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

        {/* Activate QR Modal */}
        <IonModal isOpen={showActivateModal} onDidDismiss={() => { setShowActivateModal(false); setActivateResult(null); }}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Backup Judge Activated</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => { setShowActivateModal(false); setActivateResult(null); }}>
                Close
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            {activateResult && (
              <div style={{ textAlign: 'center', paddingTop: 24 }}>
                <h3 style={{ marginBottom: 8 }}>{activateResult.judge_name} has been activated</h3>
                <p style={{ color: '#eb445a', fontWeight: 600, marginBottom: 16 }}>
                  ⚠️ The judge must scan the QR code within 15 minutes. After expiry, re-activation is required.
                </p>
                <div style={{ background: '#f4f4f4', borderRadius: 8, padding: 16, marginBottom: 16, wordBreak: 'break-all', fontSize: 13, color: '#333' }}>
                  {activateQrFullUrl}
                </div>
                <IonButton
                  expand="block"
                  onClick={() => {
                    navigator.clipboard?.writeText(activateQrFullUrl);
                    present({ message: 'Link copied', duration: 2000, color: 'success' });
                  }}
                >
                  Copy Login Link
                </IonButton>
              </div>
            )}
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
};
