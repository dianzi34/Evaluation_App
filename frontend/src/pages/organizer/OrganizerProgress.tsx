import {
  IonBadge,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { organizerApi } from '../../api/organizer';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

const CATEGORIES = [
  'AI',
  'Web Development',
  'Mobile App',
  'Data Science',
  'Cybersecurity',
  'Game Development',
  'UX/UI Design',
  'Other',
];

export const OrganizerProgress: React.FC = () => {
  const [categoryFilter, setCategoryFilter] = useState<string>('');

  // Fetch progress with 5-second polling (Week 5 requirement)
  const { data: progress, isLoading } = useQuery({
    queryKey: ['progress', categoryFilter],
    queryFn: () => organizerApi.getProgress(categoryFilter || undefined),
    refetchInterval: 5000, // Auto-refresh every 5 seconds
  });

  const getStatusColor = (status: 'red' | 'yellow' | 'green') => {
    switch (status) {
      case 'green':
        return 'success';
      case 'yellow':
        return 'warning';
      case 'red':
        return 'danger';
      default:
        return 'medium';
    }
  };

  const getStatusText = (status: 'red' | 'yellow' | 'green') => {
    switch (status) {
      case 'green':
        return 'Complete';
      case 'yellow':
        return 'In Progress';
      case 'red':
        return 'Not Started';
      default:
        return 'Unknown';
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <BackButton to="/organizer/dashboard" />
          <IonTitle>Evaluation Progress</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {/* Category Filter */}
        <IonItem>
          <IonLabel>Filter by Category</IonLabel>
          <IonSelect
            value={categoryFilter}
            placeholder="All Categories"
            onIonChange={(e) => setCategoryFilter(e.detail.value)}
          >
            <IonSelectOption value="">All Categories</IonSelectOption>
            {CATEGORIES.map((cat) => (
              <IonSelectOption key={cat} value={cat}>
                {cat}
              </IonSelectOption>
            ))}
          </IonSelect>
        </IonItem>

        {/* Auto-refresh indicator */}
        <IonCard color="light">
          <IonCardContent>
            <p className="text-sm text-gray-600">Auto-refreshing every 5 seconds...</p>
          </IonCardContent>
        </IonCard>

        {/* Progress List */}
        {isLoading ? (
          <p>Loading progress...</p>
        ) : progress && progress.length > 0 ? (
          <IonList>
            {progress.map((item) => (
              <IonCard key={item.poster_id}>
                <IonCardHeader>
                  <div className="flex items-center justify-between">
                    <IonCardTitle className="hci-poster-title">{item.poster_title}</IonCardTitle>
                    <IonBadge color={getStatusColor(item.status)}>{getStatusText(item.status)}</IonBadge>
                  </div>
                </IonCardHeader>
                <IonCardContent>
                  <p>
                    <strong>Assigned Judges:</strong> {item.assigned_judges}
                  </p>
                  <p>
                    <strong>Submitted Evaluations:</strong> {item.submitted_count} / {item.assigned_judges}
                  </p>
                  <div className="mt-2">
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${
                          item.status === 'green'
                            ? 'bg-green-500'
                            : item.status === 'yellow'
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                        }`}
                        style={{
                          width: `${item.assigned_judges > 0 ? (item.submitted_count / item.assigned_judges) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <p className="text-sm text-gray-600 mt-1">
                      {item.assigned_judges > 0
                        ? `${Math.round((item.submitted_count / item.assigned_judges) * 100)}% complete`
                        : 'No assignments'}
                    </p>
                  </div>
                </IonCardContent>
              </IonCard>
            ))}
          </IonList>
        ) : (
          <IonCard>
            <IonCardContent>
              <p className="text-center text-gray-500">No progress data available</p>
            </IonCardContent>
          </IonCard>
        )}
      </IonContent>
    </IonPage>
  );
};
