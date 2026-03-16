import { Redirect, Route, RouteComponentProps } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

interface ProtectedRouteProps {
  exact?: boolean;
  path: string;
  component: React.ComponentType<RouteComponentProps>;
  allowedRoles: ('judge' | 'organizer')[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  component: Component,
  allowedRoles,
  ...rest
}) => {
  const { isAuthenticated, userRole, token, _hasHydrated } = useAuthStore();

  // Wait for hydration to complete before checking auth
  if (!_hasHydrated) {
    return null; // or a loading spinner
  }

  // Check both isAuthenticated and token to ensure auth state is valid
  if (!isAuthenticated || !token) {
    return <Redirect to="/login" />;
  }

  if (userRole && !allowedRoles.includes(userRole)) {
    return <Redirect to="/" />;
  }

  return <Route {...rest} component={Component} />;
};

