import { createBrowserRouter, RouterProvider, Routes, Route, Navigate, useNavigate, useParams } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SocketProvider, useSocket } from './contexts/SocketContext';
import { Toaster, toast } from 'react-hot-toast';
import { useEffect, lazy, Suspense, useCallback } from 'react';
import { ProtectedRoute } from './components/ProtectedRoute';
import Layout from './components/Layout';
import LeadWonAnimation from './components/LeadWonAnimation';
import XpAnimation from './components/XpAnimation';
import { PasswordPromptHost } from './components/PasswordPromptHost';
import { ConfirmHost } from './components/ConfirmHost';
import MedalAnimation from './components/notifications/MedalAnimation';

// Lazy-loaded page components for code splitting
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Clients = lazy(() => import('./pages/Clients'));
const ClientDetail = lazy(() => import('./pages/ClientDetail'));
const Workers = lazy(() => import('./pages/Workers'));
const WorkerReport = lazy(() => import('./pages/WorkerReport'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const Training = lazy(() => import('./pages/Training'));
const TrainingDetail = lazy(() => import('./pages/TrainingDetail'));
const TrainingManagement = lazy(() => import('./pages/TrainingManagement'));
const TrainingManageDetail = lazy(() => import('./pages/TrainingManageDetail'));
const TrainingStageDetail = lazy(() => import('./pages/TrainingStageDetail'));
const TrainingStageEdit = lazy(() => import('./pages/TrainingStageEdit'));
const Exam = lazy(() => import('./pages/Exam'));
const ExamResult = lazy(() => import('./pages/ExamResult'));
const Invoice = lazy(() => import('./pages/Invoice'));
const Invoices = lazy(() => import('./pages/Invoices'));
const TgMiniApp = lazy(() => import('./pages/TgMiniApp'));
const SharedDocuments = lazy(() => import('./pages/SharedDocuments'));
const Leads = lazy(() => import('./pages/Leads'));
const LeadDetail = lazy(() => import('./pages/LeadDetail'));
const CrmDashboard = lazy(() => import('./pages/CrmDashboard'));
const Notifications = lazy(() => import('./pages/Notifications'));
const FAQ = lazy(() => import('./pages/FAQ'));
const DataAssistant = lazy(() => import('./pages/DataAssistant').then(m => ({ default: m.DataAssistant })));
const ServiceAgreements = lazy(() => import('./pages/ServiceAgreements'));
const ServiceAgreementEditor = lazy(() => import('./pages/ServiceAgreementEditor'));

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin" />
      <span className="text-sm text-gray-500 dark:text-gray-400">Yuklanmoqda...</span>
    </div>
  </div>
);

const TaskLinkRedirect = () => {
  const { id } = useParams();
  return <Navigate to={/^\d+$/.test(id ?? '') ? `/invoices?task=${id}` : '/invoices'} replace />;
};

const AppRoutes = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const socket = useSocket();

  const navigate = useNavigate();

  const handleAdminErrorClick = useCallback((t: any, taskId: number) => {
    toast.dismiss(t.id);
    navigate(`/invoices?task=${taskId}`);
  }, [navigate]);

  useEffect(() => {
    if (!socket || !user) return;
    
    if (user.role === 'ADMIN') {
      const handleAdminError = (data: any) => {
        toast((t) => (
          <button type="button" className="text-left flex flex-col gap-1 cursor-pointer" onClick={() => handleAdminErrorClick(t, data.error.taskId)}>
            <span className="font-bold text-red-600">⚠️ {data.event}</span>
            <span className="text-sm">Yangi xato hisoboti qo'shildi. Baholash uchun ustiga bosing !</span>
          </button>
        ), { duration: 6000 });
      };
      socket.on('admin_new_error_report', handleAdminError);
      return () => { socket.off('admin_new_error_report', handleAdminError); };
    }
  }, [socket, user, handleAdminErrorClick]);

  useEffect(() => {
    if (!socket || !user) return;

    const handleBounty = (data: any) => {
      if (data.createdById === user.id) {
         toast.success(`Zo'r ish! Topgan xatoyingiz tekshirildi. ${Number(data.bountyRewardUzs).toLocaleString('uz-UZ')} UZS va ${data.bountyXp} XP mukofot!`, { duration: 8000, icon: '🕵️‍♂️' });
      }
    };
    
    const handleQuality = (data: any) => {
      if (data.userId === user.id) {
         toast((t) => (
           <div className="flex flex-col gap-1">
             <span className="font-bold text-amber-600 dark:text-amber-400">🏆 Oylik Sifat Indeksi!</span>
             <span className="text-sm text-gray-700 dark:text-gray-200 border-t border-gray-200 dark:border-gray-600 mt-1 pt-1">{data.message}</span>
           </div>
         ), { duration: 10000 });
      }
    };

    socket.on('user:bounty_awarded', handleBounty);
    socket.on('user:quality_award', handleQuality);

    return () => {
      socket.off('user:bounty_awarded', handleBounty);
      socket.off('user:quality_award', handleQuality);
    };
  }, [socket, user]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-[3px] border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-gray-500 dark:text-gray-400">Yuklanmoqda...</span>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route
        path="/login"
        element={
          isAuthenticated
            ? <Navigate to={user?.role === 'SELLER' ? '/crm' : '/invoices'} />
            : <Login />
        }
      />
      <Route path="/tg/cargo" element={<TgMiniApp />} />
      <Route path="/d/:token" element={<SharedDocuments />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/leads"
          element={
            <ProtectedRoute>
              <Leads />
            </ProtectedRoute>
          }
        />
        <Route
          path="/leads/:id"
          element={
            <ProtectedRoute>
              <LeadDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/crm"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'SELLER']}>
              <CrmDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        {/* Vazifalar sahifasi olib tashlangan: eski havolalar (bildirishnomalar) Invoyslarda Jarayonlar oynasini ochadi */}
        <Route path="/tasks/:id" element={<TaskLinkRedirect />} />
        <Route path="/tasks/*" element={<Navigate to="/invoices" replace />} />
        <Route
          path="/transactions"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <Transactions />
            </ProtectedRoute>
          }
        />
        <Route path="/transactions/new" element={<ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}><Transactions /></ProtectedRoute>} />
        <Route path="/transactions/:id/edit" element={<ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}><Transactions /></ProtectedRoute>} />
        <Route
          path="/invoices"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <Invoices />
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <Clients />
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients/new"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <Clients />
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients/:id/edit"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <Clients />
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients/:id"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <ClientDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/shartnomalar"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER']}>
              <ServiceAgreements />
            </ProtectedRoute>
          }
        />
        {/* `/yangi` `:id` dan OLDIN turishi shart, aks holda u id sifatida tushuniladi */}
        <Route
          path="/shartnomalar/yangi"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER']}>
              <ServiceAgreementEditor />
            </ProtectedRoute>
          }
        />
        <Route
          path="/shartnomalar/:id"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER']}>
              <ServiceAgreementEditor />
            </ProtectedRoute>
          }
        />
        <Route
          path="/invoices/task/:taskId"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <Invoice />
            </ProtectedRoute>
          }
        />
        <Route
          path="/invoices/client/:clientId/contract/:contractId"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <Invoice />
            </ProtectedRoute>
          }
        />
        <Route
          path="/training"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER', 'SELLER']}>
              <Training />
            </ProtectedRoute>
          }
        />
        <Route path="/training/:id" element={<TrainingDetail />} />
        <Route
          path="/training/manage"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <TrainingManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/training/:id/manage"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <TrainingManageDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/training/:trainingId/stage/:stageId"
          element={<TrainingStageDetail />}
        />
        <Route
          path="/training/:trainingId/stage/:stageId/edit"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <TrainingStageEdit />
            </ProtectedRoute>
          }
        />
        <Route path="/exam/:id" element={<Exam />} />
        <Route path="/exam/:id/result" element={<ExamResult />} />
        <Route
          path="/faq"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <FAQ />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workers"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <Workers />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workers/new"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <Workers />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workers/:id/edit"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <Workers />
            </ProtectedRoute>
          }
        />
        <Route path="/workers/:id" element={<Profile />} />
        <Route path="/workers/:id/report" element={<WorkerReport />} />
        <Route
          path="/settings"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER']}>
              <Settings />
            </ProtectedRoute>
          }
        />
        <Route path="/profile" element={<ProtectedRoute allowedRoles={['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER', 'WORKER', 'OPERATOR', 'ACCOUNTANT', 'OWNER', 'SELLER']}><Profile /></ProtectedRoute>} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/data-assistant" element={<ProtectedRoute allowedRoles={['ADMIN', 'OWNER']}><DataAssistant /></ProtectedRoute>} />
      </Route>
      <Route
        path="/"
        element={
          <Navigate
            to={
              isAuthenticated
                ? (user?.role === 'SELLER' ? "/crm" : "/invoices")
                : "/login"
            }
            replace
          />
        }
      />
    </Routes>
    </Suspense>
  );
};

import { ThemeProvider } from './contexts/ThemeContext';

const AppShell = () => (
  <SocketProvider>
    <AppRoutes />
    <LeadWonAnimation />
    <MedalAnimation />
    <XpAnimation />
    <PasswordPromptHost />
    <ConfirmHost />
    {/* Xato xabari o'qib ulgurish uchun uzoqroq turadi; bir nechta qatorli izoh qatorma-qator chiqadi */}
    <Toaster position="top-right" toastOptions={{ style: { whiteSpace: 'pre-line' }, error: { duration: 7000 } }} />
  </SocketProvider>
);

/** Kutilmagan xato: router'ning inglizcha texnik sahifasi o'rniga */
const AppCrash = () => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
    <p className="text-base font-medium text-gray-800">Sahifa ochilmadi. Yangilab ko'ring.</p>
    <button type="button" onClick={() => window.location.reload()} className="min-h-10 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
      Sahifani yangilash
    </button>
  </div>
);

// "Data router" kerak: useBlocker (saqlanmagan invoysdan chiqishda so'rash) BrowserRouter'da ishlamaydi.
// Sahifalar ro'yxati avvalgidek AppRoutes ichidagi <Routes> da.
const router = createBrowserRouter([{ path: '*', element: <AppShell />, errorElement: <AppCrash /> }]);

function App() {
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (document.activeElement?.tagName === 'INPUT' && (document.activeElement as HTMLInputElement).type === 'number') {
        (document.activeElement as HTMLInputElement).blur();
      }
    };
    document.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      document.removeEventListener('wheel', handleWheel);
    };
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        {/* Tizimda "harakatni kamaytirish" yoqilgan bo'lsa, siljish va kattalashish o'rniga faqat fade */}
        <MotionConfig reducedMotion="user">
          <RouterProvider router={router} />
        </MotionConfig>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
