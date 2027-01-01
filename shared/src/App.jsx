import { useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { useData } from './context/DataContext';
import { useToast } from './components/Toast';
import { createLocalBackup, getDesktopBridge } from './utils/desktopStorage';
import Layout from './components/Layout';
import Dashboard from './pages/DashboardMonitor';
import Courses from './pages/Courses';
import Sections from './pages/Sections';
import Students from './pages/Students';
import AllStudents from './pages/AllStudents';
import Grading from './pages/GradingHub';
import GradingSection from './pages/GradingSection';
import StudentGrades from './pages/StudentGrades';
import StudentGradeView from './pages/StudentGradeView';
import StudentProfile from './pages/StudentProfile';
import ImportExport from './pages/ImportExport';
import ClassRecord from './pages/ClassRecord';
import AcademicYears from './pages/AcademicYears';
import MySchedule from './pages/MySchedule';
import ActivityLog from './pages/ActivityLog';
import ClassroomTools from './pages/ClassroomTools';
import SectionComparison from './pages/SectionComparison';
import StudentAnalytics from './pages/StudentAnalytics';
import Leaderboard from './pages/Leaderboard';
import GradingSettings from './pages/GradingSettings';
import Profile from './pages/Profile';
import RecycleBin from './pages/RecycleBin';

function AuthBootScreen() {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ backgroundColor: 'var(--canvas)', color: 'var(--ink)' }}
    >
      <div className="flex flex-col items-center gap-4 animate-fade-in">
        <div
          className="relative flex h-16 w-16 items-center justify-center rounded-[20px] p-2.5"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-float)' }}
        >
          <img src="/esims-icon.png?v=4" alt="eSIMS" className="h-full w-full object-contain rounded-[12px]" />
          <span
            className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full animate-pulse"
            style={{ backgroundColor: 'var(--brand)', boxShadow: '0 0 0 3px var(--canvas)' }}
          />
        </div>
        <div className="text-center">
          <p className="text-sm font-bold tracking-tight" style={{ color: 'var(--ink)' }}>eSIMS Desktop</p>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>Loading your local workspace...</p>
        </div>
      </div>
    </div>
  );
}

function DesktopMenuBridge() {
  const navigate = useNavigate();
  const { data } = useData();
  const { addToast } = useToast();

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge?.onMenuAction) return undefined;

    return bridge.onMenuAction(async (action) => {
      if (action === 'open-import-export') {
        navigate('/import-export');
      } else if (action === 'create-backup') {
        try {
          const res = await createLocalBackup(data, 'manual');
          if (res?.ok) {
            addToast(`Backup snapshot saved: ${res.filename}`, 'success');
          }
        } catch (err) {
          addToast(err.message || 'Could not create backup snapshot.', 'error');
        }
      }
    });
  }, [addToast, data, navigate]);

  return null;
}

function WorkspaceGate({ children }) {
  const { loading } = useAuth();
  if (loading) return <AuthBootScreen />;
  return children;
}

function App() {
  return (
    <>
      <DesktopMenuBridge />
      <Routes>
        {/* Default entry goes straight into the 100% offline-first Dashboard */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<Navigate to="/dashboard" replace />} />
        <Route path="/register" element={<Navigate to="/dashboard" replace />} />
        <Route path="/forgot-password" element={<Navigate to="/dashboard" replace />} />
        <Route path="/activate-license" element={<Navigate to="/dashboard" replace />} />
        <Route path="/admin/login" element={<Navigate to="/dashboard" replace />} />
        <Route path="/allowed-users" element={<Navigate to="/dashboard" replace />} />

        {/* Main Workspace Routes */}
        <Route element={<WorkspaceGate><Layout /></WorkspaceGate>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/academic-years" element={<AcademicYears />} />
          <Route path="/courses" element={<Courses />} />
          <Route path="/courses/:courseId/sections" element={<Sections />} />
          <Route path="/sections/:sectionId/students" element={<Students />} />
          <Route path="/students" element={<AllStudents />} />
          <Route path="/grading" element={<Grading />} />
          <Route path="/grading-settings" element={<GradingSettings />} />
          <Route path="/grading/:sectionId" element={<GradingSection />} />
          <Route path="/classroom-tools/:sectionId" element={<ClassroomTools />} />
          <Route path="/student-grades" element={<StudentGrades />} />
          <Route path="/students/:studentId" element={<StudentProfile />} />
          <Route path="/student-grades/:studentId" element={<StudentGradeView />} />
          <Route path="/class-record" element={<ClassRecord />} />
          <Route path="/my-schedule" element={<MySchedule />} />
          <Route path="/import-export" element={<ImportExport />} />
          <Route path="/activity-log" element={<ActivityLog />} />
          <Route path="/section-comparison" element={<SectionComparison />} />
          <Route path="/student-analytics" element={<StudentAnalytics />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/recycle-bin" element={<RecycleBin />} />
        </Route>

        {/* Catch all - return to dashboard */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
}

export default App;
