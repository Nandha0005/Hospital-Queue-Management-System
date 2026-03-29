import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import RegistrationForm from './components/RegistrationForm';
import DisplayScreen from './components/DisplayScreen';
import AdminLogin from './components/AdminLogin';
import AdminDashboard from './components/AdminDashboard';

function AdminSection() {
  const [token, setToken] = useState<string | null>(null);
  if (!token) return <AdminLogin onLogin={setToken} />;
  return <AdminDashboard token={token} onLogout={() => setToken(null)} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DisplayScreen />} />
        <Route path="/register" element={<RegistrationForm />} />
        <Route path="/admin" element={<AdminSection />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
