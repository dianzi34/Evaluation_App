import { Redirect, Route, RouteComponentProps } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

interface ProtectedRouteProps {
  exact?: boolean;
  path: string;
  component: React.ComponentType<RouteComponentProps>;
  allowedRoles: ('judge' | 'organizer')[];
}

/**
 * Ionic React Router requires that ProtectedRoute ALWAYS renders a <Route> —
 * never a bare <Redirect> or null at the top level. The auth check must live
 * inside Route's `render` prop so Ionic's StackManager doesn't enter an
 * infinite forceUpdate loop (Maximum update depth exceeded).
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  component: Component,
  allowedRoles,
  ...rest
}) => {
  const { isAuthenticated, userRole, token, _hasHydrated } = useAuthStore();

  return (
    <Route
      {...rest}
      render={(props) => {
        // Wait for Zustand localStorage hydration before making routing decisions
        if (!_hasHydrated) return null;

        if (!isAuthenticated || !token) {
          return <Redirect to="/login" />;
        }

        if (userRole && !allowedRoles.includes(userRole)) {
          const fallback = userRole === 'judge' ? '/judge/dashboard' : '/organizer/dashboard';
          return <Redirect to={fallback} />;
        }

        return <Component {...props} />;
      }}
    />
  );
};

