import { Route } from 'react-router-dom';
import { LoginPage } from '../pages/auth/LoginPage';
import { OrganizerLoginPage } from '../pages/auth/OrganizerLoginPage';
import { CheckinPage } from '../pages/auth/CheckinPage';
import { QrLoginPage } from '../pages/auth/QrLoginPage';
import { RecoverPage } from '../pages/auth/RecoverPage';
import { JudgeDashboard } from '../pages/judge/JudgeDashboard';
import { JudgeEvaluation } from '../pages/judge/JudgeEvaluation';
import { JudgeBpcEvaluation } from '../pages/judge/JudgeBpcEvaluation';
import { JudgeReview } from '../pages/judge/JudgeReview';
import { OrganizerDashboard } from '../pages/organizer/OrganizerDashboard';
import { OrganizerPosters } from '../pages/organizer/OrganizerPosters';
import { OrganizerJudges } from '../pages/organizer/OrganizerJudges';
import { OrganizerCoverage } from '../pages/organizer/OrganizerCoverage';
import { OrganizerMonitor } from '../pages/organizer/OrganizerMonitor';
import { OrganizerLeaderboard } from '../pages/organizer/OrganizerLeaderboard';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';

export const AppRoutes = () => {
  return (
    <>
      {/* Public Routes */}
      <Route exact path="/login" component={LoginPage} />
      <Route exact path="/organizer-login" component={OrganizerLoginPage} />
      <Route exact path="/checkin" component={CheckinPage} />
      <Route exact path="/qr-login" component={QrLoginPage} />
      <Route exact path="/recover" component={RecoverPage} />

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
        path="/judge/bpc-evaluation/:posterId"
        component={JudgeBpcEvaluation}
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
        path="/organizer/coverage"
        component={OrganizerCoverage}
        allowedRoles={['organizer']}
      />
      <ProtectedRoute
        exact
        path="/organizer/monitor"
        component={OrganizerMonitor}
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
