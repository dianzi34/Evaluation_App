import { IonRouterOutlet } from '@ionic/react';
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
  const { isAuthenticated, userRole } = useAuthStore();

  if (!isAuthenticated) {
    return <Redirect to="/login" />;
  }

  if (userRole && !allowedRoles.includes(userRole)) {
    return <Redirect to="/" />;
  }

  return <Route {...rest} component={Component} />;
};

