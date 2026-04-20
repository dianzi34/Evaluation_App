import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonToast,
} from '@ionic/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { add, create, search, trash, cloudUpload, trophy } from 'ionicons/icons';
import { useState } from 'react';
import { useHistory } from 'react-router-dom';
import { organizerApi, Poster } from '../../api/organizer';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const OrganizerPosters: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedPoster, setSelectedPoster] = useState<Poster | null>(null);
  const [formData, setFormData] = useState({ title: '', category: '', student_name: '', instructor: '' });
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [present] = useIonToast();
  const queryClient = useQueryClient();
  const history = useHistory();

  const { data: posters, isLoading } = useQuery({
    queryKey: ['posters'],
    queryFn: () => organizerApi.getPosters(),
  });

  const filteredPosters = (posters ?? []).filter((p) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return p.title.toLowerCase().includes(term) || p.student_name.toLowerCase().includes(term);
  });

  const createMutation = useMutation({
    mutationFn: organizerApi.createPoster,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['posters'] });
      await queryClient.refetchQueries({ queryKey: ['posters'] });
      setShowAddModal(false);
      setFormData({ title: '', category: '', student_name: '', instructor: '' });
      present({ message: 'Poster created successfully', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to create poster', duration: 3000, color: 'danger' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<Poster> }) => organizerApi.updatePoster(id, data),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['posters'] });
      await queryClient.refetchQueries({ queryKey: ['posters'] });
      setShowEditModal(false);
      setSelectedPoster(null);
      setFormData({ title: '', category: '', student_name: '', instructor: '' });
      present({ message: 'Poster updated successfully', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to update poster', duration: 3000, color: 'danger' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: organizerApi.deletePoster,
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['posters'] });
      await queryClient.refetchQueries({ queryKey: ['posters'] });
      present({ message: 'Poster deleted successfully', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to delete poster', duration: 3000, color: 'danger' });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: organizerApi.uploadPostersCSV,
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['posters'] });
      await queryClient.refetchQueries({ queryKey: ['posters'] });
      setShowUploadModal(false);
      setCsvFile(null);
      const message = `Successfully imported ${data.imported} poster(s)${data.errors.length > 0 ? `. ${data.errors.length} error(s).` : ''}`;
      present({ message, duration: 3000, color: data.errors.length > 0 ? 'warning' : 'success' });
      if (data.errors.length > 0) {
        console.error('Import errors:', data.errors);
      }
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to upload CSV', duration: 3000, color: 'danger' });
    },
  });

  const handleAdd = () => {
    setFormData({ title: '', category: '', student_name: '', instructor: '' });
    setShowAddModal(true);
  };

  const handleEdit = (poster: Poster) => {
    setSelectedPoster(poster);
    setFormData({ title: poster.title, category: poster.category, student_name: poster.student_name, instructor: poster.instructor ?? '' });
    setShowEditModal(true);
  };

  const handleDelete = (poster: Poster) => {
    if (window.confirm(`Are you sure you want to delete "${poster.title}"?`)) {
      deleteMutation.mutate(poster.id);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPoster) {
      updateMutation.mutate({ id: selectedPoster.id, data: formData });
    } else {
      createMutation.mutate(formData as any);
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
          <IonTitle>Manage Posters</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {/* Search */}
        <div className="space-y-4 mb-4">
          <IonItem>
            <IonIcon icon={search} slot="start" />
            <IonInput
              placeholder="Search by title or student name"
              value={searchTerm}
              onIonInput={(e) => setSearchTerm(e.detail.value!)}
            />
          </IonItem>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2 mb-4">
          <IonButton expand="block" onClick={handleAdd}>
            <IonIcon icon={add} slot="start" />
            Add New Poster
          </IonButton>
          <IonButton expand="block" color="secondary" onClick={() => setShowUploadModal(true)}>
            <IonIcon icon={cloudUpload} slot="start" />
            Upload CSV
          </IonButton>
          <IonButton expand="block" onClick={() => history.push('/organizer/leaderboard')}>
            <IonIcon icon={trophy} slot="start" />
            GENERATE LEADERBOARD
          </IonButton>
        </div>

        {/* Total count */}
        <p className="text-gray-600 mb-2">
          Total: {isLoading ? '—' : filteredPosters.length} poster{filteredPosters.length === 1 ? '' : 's'}
        </p>

        {/* Poster List */}
        {isLoading ? (
          <p>Loading posters...</p>
        ) : filteredPosters.length > 0 ? (
          <IonList>
            {filteredPosters.map((poster) => (
              <IonCard key={poster.id}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <div style={{ flex: 1 }}>
                    <IonCardHeader>
                      <IonCardTitle className="hci-poster-title" style={{ textAlign: 'left' }}>{poster.title}</IonCardTitle>
                    </IonCardHeader>
                    <IonCardContent>
                      <p><strong>Category:</strong> {poster.category}</p>
                      <p><strong>Student:</strong> {poster.student_name}</p>
                      {poster.instructor && (
                        <p><strong>Instructor:</strong> {poster.instructor}</p>
                      )}
                      <div className="flex gap-2 mt-4">
                        <IonButton size="small" onClick={() => handleEdit(poster)}>
                          <IonIcon icon={create} slot="start" />
                          Edit
                        </IonButton>
                        <IonButton size="small" color="danger" onClick={() => handleDelete(poster)}>
                          <IonIcon icon={trash} slot="start" />
                          Delete
                        </IonButton>
                      </div>
                    </IonCardContent>
                  </div>
                  <div style={{ padding: '16px', flexShrink: 0 }}>
                    <div style={{
                      width: 64, height: 64, borderRadius: '50%',
                      backgroundColor: '#c0392b',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: 'white', fontSize: 26, fontWeight: 800,
                      userSelect: 'text',
                    }}>
                      {poster.id}
                    </div>
                  </div>
                </div>
              </IonCard>
            ))}
          </IonList>
        ) : (
          <IonCard>
            <IonCardContent>
              <p className="text-center text-gray-500">{searchTerm ? 'No posters match your search' : 'No posters found'}</p>
            </IonCardContent>
          </IonCard>
        )}

        {/* Add Modal */}
        <IonModal isOpen={showAddModal} onDidDismiss={() => setShowAddModal(false)}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Add New Poster</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setShowAddModal(false)}>
                Close
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <form onSubmit={handleSubmit}>
              <IonItem>
                <IonLabel position="stacked">Title *</IonLabel>
                <IonInput
                  value={formData.title}
                  onIonInput={(e) => setFormData({ ...formData, title: e.detail.value! })}
                  required
                />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Category *</IonLabel>
                <IonInput
                  value={formData.category}
                  onIonInput={(e) => setFormData({ ...formData, category: e.detail.value! })}
                  required
                />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Student Name *</IonLabel>
                <IonInput
                  value={formData.student_name}
                  onIonInput={(e) => setFormData({ ...formData, student_name: e.detail.value! })}
                  required
                />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Instructor</IonLabel>
                <IonInput
                  value={formData.instructor}
                  onIonInput={(e) => setFormData({ ...formData, instructor: e.detail.value! })}
                />
              </IonItem>
              <IonButton expand="block" type="submit" disabled={createMutation.isPending} className="mt-4">
                {createMutation.isPending ? 'Creating...' : 'Create Poster'}
              </IonButton>
            </form>
          </IonContent>
        </IonModal>

        {/* Edit Modal */}
        <IonModal isOpen={showEditModal} onDidDismiss={() => setShowEditModal(false)}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Edit Poster</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setShowEditModal(false)}>
                Close
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <form onSubmit={handleSubmit}>
              <IonItem>
                <IonLabel position="stacked">Title *</IonLabel>
                <IonInput
                  value={formData.title}
                  onIonInput={(e) => setFormData({ ...formData, title: e.detail.value! })}
                  required
                />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Category *</IonLabel>
                <IonInput
                  value={formData.category}
                  onIonInput={(e) => setFormData({ ...formData, category: e.detail.value! })}
                  required
                />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Student Name *</IonLabel>
                <IonInput
                  value={formData.student_name}
                  onIonInput={(e) => setFormData({ ...formData, student_name: e.detail.value! })}
                  required
                />
              </IonItem>
              <IonItem>
                <IonLabel position="stacked">Instructor</IonLabel>
                <IonInput
                  value={formData.instructor}
                  onIonInput={(e) => setFormData({ ...formData, instructor: e.detail.value! })}
                />
              </IonItem>
              <IonButton expand="block" type="submit" disabled={updateMutation.isPending} className="mt-4">
                {updateMutation.isPending ? 'Updating...' : 'Update Poster'}
              </IonButton>
            </form>
          </IonContent>
        </IonModal>

        {/* Upload CSV Modal */}
        <IonModal isOpen={showUploadModal} onDidDismiss={() => setShowUploadModal(false)}>
          <IonHeader>
            <EventBrandToolbar />
            <IonToolbar>
              <IonTitle>Upload Posters CSV</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setShowUploadModal(false)}>
                Close
              </IonButton>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonItem>
              <IonLabel position="stacked">CSV File</IonLabel>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                style={{ marginTop: '8px' }}
              />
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
