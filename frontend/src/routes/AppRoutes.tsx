import { Route } from 'react-router-dom';
import { LoginPage } from '../pages/auth/LoginPage';
import { CheckinPage } from '../pages/auth/CheckinPage';
import { QrLoginPage } from '../pages/auth/QrLoginPage';
import { JudgeDashboard } from '../pages/judge/JudgeDashboard';
import { JudgeEvaluation } from '../pages/judge/JudgeEvaluation';
import { JudgeReview } from '../pages/judge/JudgeReview';
import { OrganizerDashboard } from '../pages/organizer/OrganizerDashboard';
import { OrganizerPosters } from '../pages/organizer/OrganizerPosters';
import { OrganizerJudges } from '../pages/organizer/OrganizerJudges';
import { OrganizerAssignments } from '../pages/organizer/OrganizerAssignments';
import { OrganizerProgress } from '../pages/organizer/OrganizerProgress';
import { OrganizerCoverage } from '../pages/organizer/OrganizerCoverage';
import { OrganizerLeaderboard } from '../pages/organizer/OrganizerLeaderboard';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';

export const AppRoutes = () => {
  return (
    <>
      {/* Public Routes */}
      <Route exact path="/login" component={LoginPage} />
      <Route exact path="/checkin" component={CheckinPage} />
      <Route exact path="/qr-login" component={QrLoginPage} />

      {/* Judge Routes */}
      <ProtectedRoute
        exact
        path="/judge/dashboard"
        component={JudgeDashboard}
        allowedRoles={['judge']}
      />
      <ProtectedRoute
        exact
        path="/judge/evaluation/:posterId"
        component={JudgeEvaluation}
        allowedRoles={['judge']}
      />
      <ProtectedRoute
        exact
        path="/judge/review/:posterId"
        component={JudgeReview}
        allowedRoles={['judge']}
      />

      {/* Organizer Routes */}
      <ProtectedRoute
        exact
        path="/organizer/dashboard"
        component={OrganizerDashboard}
        allowedRoles={['organizer']}
      />
      <ProtectedRoute
        exact
        path="/organizer/posters"
        component={OrganizerPosters}
        allowedRoles={['organizer']}
      />
      <ProtectedRoute
        exact
        path="/organizer/judges"
        component={OrganizerJudges}
        allowedRoles={['organizer']}
      />
      <ProtectedRoute
        exact
        path="/organizer/assignments"
        component={OrganizerAssignments}
        allowedRoles={['organizer']}
      />
      <ProtectedRoute
        exact
        path="/organizer/progress"
        component={OrganizerProgress}
        allowedRoles={['organizer']}
      />
      <ProtectedRoute
        exact
        path="/organizer/coverage"
        component={OrganizerCoverage}
        allowedRoles={['organizer']}
      />
      <ProtectedRoute
        exact
        path="/organizer/leaderboard"
        component={OrganizerLeaderboard}
        allowedRoles={['organizer']}
      />
    </>
  );
};
