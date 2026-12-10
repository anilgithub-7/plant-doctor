import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, tokenStore } from "./api";
import { FullPageLoader } from "./components/ui";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const signIn = useCallback(({ token, user }) => {
    tokenStore.set(token);
    setUser(user);
  }, []);

  const signOut = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!tokenStore.get()) return setReady(true);
    api.me().then(setUser).catch(() => tokenStore.set(null)).finally(() => setReady(true));
  }, []);

  useEffect(() => {
    window.addEventListener("pd:logout", signOut);
    return () => window.removeEventListener("pd:logout", signOut);
  }, [signOut]);

  return (
    <AuthContext.Provider value={{ user, setUser, signIn, signOut, ready }}>
      {ready ? children : <FullPageLoader />}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export function RequireAuth({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

export function PublicOnly({ children }) {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;
  return children;
}
