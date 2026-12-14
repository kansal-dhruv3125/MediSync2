import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import LoadingScreen from "./LoadingScreen";

/**
 * Keeps an already authenticated user off /login and /signup.
 * Both guards wait for session verification first, which prevents the
 * login -> dashboard -> login redirect loop.
 */
export default function PublicOnlyRoute() {
  const { initializing, isAuthenticated } = useAuth();

  if (initializing) {
    return <LoadingScreen message="Checking your session…" />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
