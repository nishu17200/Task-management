import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Toast from './components/Toast';
import Dashboard from './components/Dashboard';
import { getDashboardPath } from './utils/roleHelper';
import TaskList from './components/TaskList';
import CreateTask from './components/CreateTask';
import TaskDetail from './components/TaskDetail';
import TaskSend from './components/TaskSend';
import TaskReceived from './components/TaskReceived';
import Attendance from './components/Attendance';
import AttendanceManagement from './components/AttendanceManagement';
import BirthdayCalendar from './components/BirthdayCalendar';
import Profile from './components/Profile';
import UserManagement from './components/UserManagement';
import AdminTaskControl from './components/AdminTaskControl';
import BranchManagement from './components/BranchManagement';
import TeamManagement from './components/TeamManagement';
import Reports from './components/Reports';
import Approvals from './components/Approvals';
import AdminDashboard from './components/AdminDashboard';
import BranchManagerDashboard from './components/BranchManagerDashboard';
import TeamLeadDashboard from './components/TeamLeadDashboard';
import EmployeeDashboard from './components/EmployeeDashboard';
import AssignTask from './components/AssignTask';
import AssignMyTask from './components/AssignMyTask';
import MyTasks from './components/MyTasks';
import TaskAnalysis from './components/TaskAnalysis';
import EmployeePerformance from './components/EmployeePerformance';
import Login from './components/Login';
import Register from './components/Register';
import VerifyEmail from './components/VerifyEmail';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import BranchManagerRoute from './components/BranchManagerRoute';
import { ProtectedDashboardRoute } from './components/ProtectedDashboardRoute';
import BranchTasks from './components/BranchTasks';
import BranchAnalysis from './components/BranchAnalysis';
import BranchTeams from './components/BranchTeams';
import BranchEmployees from './components/BranchEmployees';
import DashboardDetails from './components/DashboardDetails';
import AdminTaskHistory from './components/AdminTaskHistory';
import BranchManagerTaskHistory from './components/BranchManagerTaskHistory';
import TeamLeadTaskHistory from './components/TeamLeadTaskHistory';
import './styles/index.css';
import './styles/toast.css';
import './styles/profile.css';
import './styles/admin.css';
import './styles/attendance.css';
import './styles/attendance-management.css';
import './styles/approvals.css';
import './styles/birthday-calendar.css';
import './styles/branch-management.css';
import './styles/team-management.css';
import './styles/dashboard.css';
import './styles/assign-task.css';
import './styles/my-tasks.css';
import './styles/analysis.css';
import './styles/employee-performance.css';
import './styles/premium-ui.css';
import './styles/final-visibility-fixes.css';
import './styles/login-modern.css';
import './styles/authenticated-premium.css';

// Smart dashboard router that redirects to role-specific dashboard
const DashboardRouter = () => {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  const dashboardPath = getDashboardPath(user);

  // If user is already on the correct dashboard path, show the dashboard
  // Otherwise redirect to role-specific dashboard
  if (dashboardPath === '/dashboard') {
    return <Dashboard />;
  }

  return <Navigate to={dashboardPath} replace />;
};

function App() {
  return (
    <Router>
      <AuthProvider>
        <Toast />
        <Routes>
          {/* Auth Routes (no Layout) */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify-email" element={<VerifyEmail />} />

          {/* Protected Routes (with Layout) */}
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <Layout>
                  <Routes>
                    <Route path="/" element={<DashboardRouter />} />
                    <Route path="/dashboard" element={<DashboardRouter />} />
                    <Route path="/dashboard/details/:type" element={<DashboardDetails />} />
                    <Route path="/tasks" element={<TaskList />} />
                    <Route path="/tasks/create" element={<CreateTask />} />
                    <Route path="/tasks/send" element={<TaskSend />} />
                    <Route path="/tasks/received" element={<TaskReceived />} />
                    <Route path="/tasks/:id" element={<TaskDetail />} />
                    <Route path="/attendance" element={<Attendance />} />
                    <Route path="/birthdays" element={<BirthdayCalendar />} />
                    <Route
                      path="/attendance-management"
                      element={
                        <AdminRoute allowHRAccess={true}>
                          <AttendanceManagement />
                        </AdminRoute>
                      }
                    />
                    <Route
                      path="/approvals"
                      element={
                        <AdminRoute allowHRAccess={true}>
                          <Approvals />
                        </AdminRoute>
                      }
                    />
                    <Route path="/profile" element={<Profile />} />
                    <Route
                      path="/user-management"
                      element={
                        <AdminRoute>
                          <UserManagement />
                        </AdminRoute>
                      }
                    />
                    <Route
                      path="/branch-management"
                      element={
                        <AdminRoute>
                          <BranchManagement />
                        </AdminRoute>
                      }
                    />
                    <Route
                      path="/team-management"
                      element={
                        <AdminRoute>
                          <TeamManagement />
                        </AdminRoute>
                      }
                    />
                    <Route
                      path="/admin-task-control"
                      element={
                        <AdminRoute>
                          <AdminTaskControl />
                        </AdminRoute>
                      }
                    />
                    <Route
                      path="/reports"
                      element={
                        <AdminRoute>
                          <Reports />
                        </AdminRoute>
                      }
                    />
                    <Route
                      path="/admin-dashboard"
                      element={
                        <ProtectedDashboardRoute requiredRole="ADMIN">
                          <AdminDashboard />
                        </ProtectedDashboardRoute>
                      }
                    />
                    <Route
                      path="/branch-manager-dashboard"
                      element={
                        <ProtectedDashboardRoute requiredRole="BRANCH_MANAGER">
                          <BranchManagerDashboard />
                        </ProtectedDashboardRoute>
                      }
                    />
                    <Route
                      path="/team-lead-dashboard"
                      element={
                        <ProtectedDashboardRoute requiredRole="TEAM_LEAD">
                          <TeamLeadDashboard />
                        </ProtectedDashboardRoute>
                      }
                    />
                    <Route
                      path="/employee-dashboard"
                      element={
                        <ProtectedDashboardRoute requiredRole="EMPLOYEE">
                          <EmployeeDashboard />
                        </ProtectedDashboardRoute>
                      }
                    />
                    <Route
                      path="/assign-task"
                      element={<AssignTask />}
                    />
                    <Route
                      path="/assign-my-task"
                      element={
                        <ProtectedDashboardRoute requiredRole="TEAM_LEAD">
                          <AssignMyTask />
                        </ProtectedDashboardRoute>
                      }
                    />
                    <Route
                      path="/my-tasks"
                      element={<MyTasks />}
                    />
                    <Route
                      path="/task-analysis"
                      element={<TaskAnalysis />}
                    />
                    <Route
                      path="/employee-performance"
                      element={<EmployeePerformance />}
                    />
                    <Route
                      path="/branch-tasks"
                      element={
                        <BranchManagerRoute>
                          <BranchTasks />
                        </BranchManagerRoute>
                      }
                    />
                    <Route
                      path="/branch-analysis"
                      element={
                        <BranchManagerRoute>
                          <BranchAnalysis />
                        </BranchManagerRoute>
                      }
                    />
                    <Route
                      path="/branch-teams"
                      element={
                        <BranchManagerRoute>
                          <BranchTeams />
                        </BranchManagerRoute>
                      }
                    />
                    <Route
                      path="/branch-employees"
                      element={
                        <BranchManagerRoute>
                          <BranchEmployees />
                        </BranchManagerRoute>
                      }
                    />
                    <Route
                      path="/task-history"
                      element={
                        <AdminRoute>
                          <AdminTaskHistory />
                        </AdminRoute>
                      }
                    />
                    <Route
                      path="/branch-task-history"
                      element={
                        <BranchManagerRoute>
                          <BranchManagerTaskHistory />
                        </BranchManagerRoute>
                      }
                    />
                    <Route
                      path="/team-task-history"
                      element={
                        <ProtectedDashboardRoute requiredRole="TEAM_LEAD">
                          <TeamLeadTaskHistory />
                        </ProtectedDashboardRoute>
                      }
                    />
                    <Route path="*" element={<Navigate to="/dashboard" replace />} />
                  </Routes>
                </Layout>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </Router>
  );
}

export default App;
