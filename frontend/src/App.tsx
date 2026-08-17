import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { WebSocketProvider } from './context/WebSocketContext';

import { MainLayout } from './layouts/MainLayout';
import { AuthLayout } from './layouts/AuthLayout';

import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { Inbox } from './pages/Inbox';
import { Sent } from './pages/Sent';
import { Compose } from './pages/Compose';
import { MessageDetail } from './pages/MessageDetail';
import { SharedMessage } from './pages/SharedMessage';
import { SecurityActivity } from './pages/SecurityActivity';
import { Sessions } from './pages/Sessions';
import { Profile } from './pages/Profile';
import { NotFound } from './pages/NotFound';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 10,
    },
  },
});

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <WebSocketProvider>
            <Router>
              <Routes>
                {/* Public Auth Routes */}
                <Route element={<AuthLayout />}>
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                </Route>

                {/* External / Public Shared Message Viewer */}
                <Route path="/shared/:token" element={<SharedMessage />} />

                {/* Protected Application Routes */}
                <Route element={<MainLayout />}>
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/inbox" element={<Inbox />} />
                  <Route path="/sent" element={<Sent />} />
                  <Route path="/compose" element={<Compose />} />
                  <Route path="/message/:id" element={<MessageDetail />} />
                  <Route path="/security" element={<SecurityActivity />} />
                  <Route path="/sessions" element={<Sessions />} />
                  <Route path="/profile" element={<Profile />} />
                </Route>

                {/* 404 Fallback */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Router>
          </WebSocketProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
