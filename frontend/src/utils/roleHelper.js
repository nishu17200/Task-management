export const normalizeRole = (role) => {
  if (!role) return null;
  const roleMap = {
    'admin': 'ADMIN',
    'Admin': 'ADMIN',
    'ADMIN': 'ADMIN',
    'branch manager': 'BRANCH_MANAGER',
    'Branch Manager': 'BRANCH_MANAGER',
    'BRANCH_MANAGER': 'BRANCH_MANAGER',
    'team lead': 'TEAM_LEAD',
    'Team Lead': 'TEAM_LEAD',
    'TEAM_LEAD': 'TEAM_LEAD',
    'employee': 'EMPLOYEE',
    'Employee': 'EMPLOYEE',
    'EMPLOYEE': 'EMPLOYEE',
  };
  return roleMap[role] || role;
};

export const hasAdminAccess = (userOrRole) => {
  if (!userOrRole) return false;

  if (typeof userOrRole === 'string') {
    return normalizeRole(userOrRole) === 'ADMIN';
  }

  const teamName = userOrRole.team_name || userOrRole.team;

  return (
    normalizeRole(userOrRole.role) === 'ADMIN' ||
    userOrRole.is_hr === true ||
    userOrRole.is_hr_admin === true ||
    (typeof teamName === 'string' && teamName.trim().toLowerCase() === 'hr')
  );
};

export const getDashboardPath = (roleOrUser) => {
  if (hasAdminAccess(roleOrUser)) {
    return '/admin-dashboard';
  }

  const role = typeof roleOrUser === 'object' ? roleOrUser?.role : roleOrUser;
  const normalizedRole = normalizeRole(role);
  const dashboardMap = {
    'ADMIN': '/admin-dashboard',
    'BRANCH_MANAGER': '/branch-manager-dashboard',
    'TEAM_LEAD': '/team-lead-dashboard',
    'EMPLOYEE': '/employee-dashboard',
  };
  return dashboardMap[normalizedRole] || '/';
};

export const getRoleDisplayName = (role) => {
  const displayMap = {
    'ADMIN': 'Admin',
    'BRANCH_MANAGER': 'Branch Manager',
    'TEAM_LEAD': 'Team Lead',
    'EMPLOYEE': 'Employee',
  };
  return displayMap[normalizeRole(role)] || role;
};
