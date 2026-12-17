import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  changePasswordRequest,
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  updateProfileRequest,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await getCurrentUser();
      const user = response?.data?.user ?? null;
      setCurrentUser(user);
      return user;
    } catch {
      setCurrentUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const register = useCallback(async ({ name, email, password }) => {
    const response = await registerUser({ name, email, password });
    const user = response?.data?.user ?? null;
    setCurrentUser(user);
    return user;
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const response = await loginUser({ email, password });
    const user = response?.data?.user ?? null;
    setCurrentUser(user);
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setCurrentUser(null);
    }
  }, []);

  const updateProfile = useCallback(async ({ name, avatar }) => {
    const response = await updateProfileRequest({ name, avatar });
    const user = response?.data?.user ?? null;
    if (user) {
      setCurrentUser(user);
    }
    return response;
  }, []);

  const changePassword = useCallback(async ({ currentPassword, newPassword, confirmPassword }) => {
    const response = await changePasswordRequest({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    const user = response?.data?.user ?? null;
    if (user) {
      setCurrentUser(user);
    }
    return response;
  }, []);

  const value = useMemo(
    () => ({
      currentUser,
      isAuthenticated: Boolean(currentUser),
      isLoading,
      register,
      login,
      logout,
      checkAuth,
      updateProfile,
      changePassword,
    }),
    [currentUser, isLoading, register, login, logout, checkAuth, updateProfile, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
