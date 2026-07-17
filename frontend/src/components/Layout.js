import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Briefcase,
  Building2,
  Cake,
  ClipboardCheck,
  ClipboardPlus,
  GitBranch,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  Network,
  PlusCircle,
  ScrollText,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  UserRound,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { hasAdminAccess, normalizeRole, getDashboardPath } from '../utils/roleHelper';
import NotificationBell from './NotificationBell';

const Layout = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, isAuthenticated } = useAuth();
  const [punchedNavPath, setPunchedNavPath] = useState('');
  const punchTimerRef = useRef(null);

  const isActive = (path) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    // For /profile and other single-segment paths, match exactly
    if (path === '/profile') {
      return location.pathname === '/profile';
    }
    // For /tasks paths, allow children (e.g., /tasks/send, /tasks/received)
    return location.pathname.startsWith(path) && (
      location.pathname === path ||
      location.pathname[path.length] === '/'
    );
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  useEffect(() => {
    return () => {
      if (punchTimerRef.current) {
        clearTimeout(punchTimerRef.current);
      }
    };
  }, []);

  const triggerNavPunch = (path) => {
    if (punchTimerRef.current) {
      clearTimeout(punchTimerRef.current);
    }

    setPunchedNavPath(path);
    punchTimerRef.current = setTimeout(() => {
      setPunchedNavPath('');
    }, 520);
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: { duration: 0.5, ease: 'easeOut' },
    },
  };

  // Base items available to all authenticated users
  // Note: Create Task, Task Send, Task Received are old workflow - not used by Admin (Phase 10)
  const baseNavItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/tasks', label: 'All Tasks', icon: ListChecks },
    { path: '/tasks/create', label: 'Create Task', icon: PlusCircle },
    { path: '/tasks/send', label: 'Task Send', icon: Send },
    { path: '/tasks/received', label: 'Task Received', icon: Inbox },
  ];

  // Attendance item (available to all users)
  const attendanceNavItem = { path: '/attendance', label: 'Attendance', icon: MapPin };

  // Birthday Calendar item (available to all users)
  const birthdayCalendarNavItem = { path: '/birthdays', label: 'Birthday Calendar', icon: Cake };

  // Attendance Management item (Admin or HR Access only)
  const attendanceManagementNavItem = { path: '/attendance-management', label: 'Attendance Management', icon: ClipboardCheck };

  // Approvals item (Admin or HR Access only)
  const approvalsNavItem = { path: '/approvals', label: 'Approvals', icon: ShieldCheck };

  // Performance analysis item (Admin/HR and Branch Manager)
  const employeePerformanceItem = { path: '/employee-performance', label: 'Employee Performance', icon: BarChart3 };

  // Admin-only items
  const adminNavItems = [
    { path: '/user-management', label: 'User Management', icon: Users },
    { path: '/branch-management', label: 'Branch Management', icon: Building2 },
    { path: '/team-management', label: 'Team Management', icon: Network },
    { path: '/admin-task-control', label: 'Admin Task Control', icon: SlidersHorizontal },
    { path: '/task-analysis', label: 'Task Analysis', icon: BarChart3 },
    employeePerformanceItem,
    { path: '/task-history', label: 'Task History', icon: ScrollText },
  ];

  // Profile item (always last)
  const profileNavItem = { path: '/profile', label: 'Profile', icon: UserRound };

  // Determine which items to show based on user role
  const normalizedRole = normalizeRole(user?.role);
  const isAdmin = hasAdminAccess(user);
  const isBranchManager = normalizedRole === 'BRANCH_MANAGER';
  const isTeamLead = normalizedRole === 'TEAM_LEAD';
  const isEmployee = normalizedRole === 'EMPLOYEE';

  // Update dashboard link based on role
  const dashboardPath = getDashboardPath(user);
  const dashboardItem = { path: dashboardPath, label: 'Dashboard', icon: LayoutDashboard };

  // Team Lead assign task item (Phase 7)
  const assignTaskItem = { path: '/assign-task', label: 'Assign Task', icon: ClipboardPlus };
  const assignMyTaskItem = { path: '/assign-my-task', label: 'Assign My Task', icon: PlusCircle };

  // Employee my tasks item (Phase 8)
  const myTasksItem = { path: '/my-tasks', label: 'My Tasks', icon: ListChecks };

  // Branch Manager items
  const branchTasksItem = { path: '/branch-tasks', label: 'Branch Tasks', icon: Briefcase };
  const branchTeamsItem = { path: '/branch-teams', label: 'Branch Teams', icon: GitBranch };
  const branchEmployeesItem = { path: '/branch-employees', label: 'Branch Employees', icon: UserCog };
  const branchAnalysisItem = { path: '/branch-analysis', label: 'Branch Analysis', icon: BarChart3 };
  const branchTaskHistoryItem = { path: '/branch-task-history', label: 'Task History', icon: ScrollText };

  // Team Lead items
  const teamTaskHistoryItem = { path: '/team-task-history', label: 'Task History', icon: ScrollText };

  const navItems = isAdmin
    ? [dashboardItem, ...adminNavItems, attendanceManagementNavItem, approvalsNavItem, birthdayCalendarNavItem, profileNavItem]
    : isBranchManager
    ? [dashboardItem, branchTasksItem, branchTeamsItem, branchEmployeesItem, branchAnalysisItem, employeePerformanceItem, branchTaskHistoryItem, profileNavItem]
    : isTeamLead
    ? [dashboardItem, assignTaskItem, assignMyTaskItem, teamTaskHistoryItem, birthdayCalendarNavItem, attendanceNavItem, profileNavItem]
    : isEmployee
    ? [dashboardItem, myTasksItem, birthdayCalendarNavItem, attendanceNavItem, profileNavItem]
    : [dashboardItem, ...baseNavItems.slice(1), birthdayCalendarNavItem, attendanceNavItem, profileNavItem];

  return (
    <div className="app-container">
      <div className="premium-ambient-stage" aria-hidden="true">
        <div className="premium-ambient-grid" />
        <div className="premium-ambient-beam premium-ambient-beam-one" />
        <div className="premium-ambient-beam premium-ambient-beam-two" />
        <div className="premium-ambient-scanline" />
        <div className="premium-ambient-circuit premium-ambient-circuit-one" />
        <div className="premium-ambient-circuit premium-ambient-circuit-two" />
      </div>

      {/* Sidebar */}
      <motion.aside
        className="sidebar"
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <div className="sidebar-header">
          <motion.div
            className="sidebar-logo-container"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <img src="/nova-logo-official.svg" alt="NOVA Logo" className="sidebar-logo" />
          </motion.div>
        </div>

        <motion.nav
          className="sidebar-nav"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {navItems.map((item) => {
            const Icon = item.icon;

            return (
              <motion.li
                key={item.path}
                className={`${isActive(item.path) ? 'active' : ''} ${punchedNavPath === item.path ? 'nav-punched' : ''}`}
                variants={itemVariants}
                whileHover={{ x: 4 }}
                whileTap={{ scale: 0.94, x: -8 }}
              >
                <Link to={item.path} onClick={() => triggerNavPunch(item.path)}>
                  <span className="nav-icon" aria-hidden="true">
                    <Icon size={18} strokeWidth={2.2} />
                  </span>
                  <span className="nav-label">{item.label}</span>
                  <span className="nav-impact" aria-hidden="true" />
                </Link>
              </motion.li>
            );
          })}
        </motion.nav>

        {isAuthenticated && (
          <div className="sidebar-footer">
            <div className="user-info">
              <div className="user-avatar">{user?.full_name?.[0]?.toUpperCase()}</div>
              <div className="user-details">
                <div className="user-name">{user?.full_name}</div>
                <div className="user-role">{user?.role}</div>
              </div>
            </div>
            <motion.button
              className="logout-btn"
              onClick={handleLogout}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <LogOut size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>Logout</span>
            </motion.button>
          </div>
        )}
      </motion.aside>

      {/* Main Content */}
      <div className="main-content">
        {/* Header */}
        <motion.header
          className="header"
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        >
          <div className="header-left">
            <motion.div
              className="header-logo-section"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2, duration: 0.5 }}
            >
              <img src="/nova-logo-official.svg" alt="NOVA Logo" className="header-logo" />
              <div className="header-text">
                <h1 className="header-title">NOVA</h1>
                <p className="header-subtitle">Task Management System</p>
              </div>
            </motion.div>
          </div>
          <div className="header-right">
            <div className="premium-workspace-pill" aria-hidden="true">
              <span />
              Live Workspace
            </div>
            <NotificationBell isAuthenticated={isAuthenticated} />
          </div>
        </motion.header>

        {/* Content Area */}
        <motion.div
          className="content"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          key={location.pathname}
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
};

export default Layout;
