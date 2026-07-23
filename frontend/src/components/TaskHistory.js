import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, formatDuration } from '../utils/dateUtils';
import '../styles/admin.css';

/**
 * Task History Component
 *
 * Displays task history from the last 3 calendar months.
 * Supports role-based views: Team Lead, Branch Manager, Admin
 */

const TaskHistory = ({ userRole = 'team-lead' }) => {
  const { token } = useAuth();

  // State
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalTasks, setTotalTasks] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [dateRange, setDateRange] = useState({});

  // Filters
  const [filters, setFilters] = useState({
    employee_id: null,
    branch_id: null,
    team_id: null,
    task_date: null,
  });
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [showEmployeeSuggestions, setShowEmployeeSuggestions] = useState(false);

  // Filter options
  const [filterOptions, setFilterOptions] = useState({
    employees: [],
    teams: [],
    branches: [],
  });

  const PAGE_SIZE = 20;

  // Fetch filter options on mount
  useEffect(() => {
    if (token) {
      fetchFilterOptions();
    }
  }, [token, userRole]);

  // Fetch task history when filters change
  useEffect(() => {
    if (token) {
      fetchTaskHistory();
    }
  }, [token, userRole, filters, currentPage]);

  useEffect(() => {
    if (!filters.employee_id) return;

    const selectedEmployee = filterOptions.employees?.find(
      emp => String(emp.id) === String(filters.employee_id)
    );

    if (selectedEmployee) {
      setEmployeeSearch(selectedEmployee.full_name || '');
    }
  }, [filters.employee_id, filterOptions.employees]);

  const fetchFilterOptions = async () => {
    try {
      let endpoint = '';
      if (userRole === 'team-lead') {
        endpoint = '/api/task-history/filter-options/team-lead';
      } else if (userRole === 'branch-manager') {
        endpoint = '/api/task-history/filter-options/branch-manager';
      } else if (userRole === 'admin') {
        endpoint = '/api/task-history/filter-options/admin';
      }

      const response = await fetch(`http://localhost:8000${endpoint}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        setFilterOptions(data);
      }
    } catch (err) {
      console.error('Error fetching filter options:', err);
    }
  };

  const fetchTaskHistory = async () => {
    setLoading(true);
    try {
      let endpoint = '';
      if (userRole === 'team-lead') {
        endpoint = '/api/task-history/team-lead';
      } else if (userRole === 'branch-manager') {
        endpoint = '/api/task-history/branch-manager';
      } else if (userRole === 'admin') {
        endpoint = '/api/task-history/admin';
      }

      const queryParams = new URLSearchParams({
        skip: (currentPage - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
        ...(filters.employee_id && { employee_id: filters.employee_id }),
        ...(filters.branch_id && { branch_id: filters.branch_id }),
        ...(filters.team_id && { team_id: filters.team_id }),
        ...(filters.task_date && { task_date: filters.task_date }),
      });

      const response = await fetch(
        `http://localhost:8000${endpoint}?${queryParams}`,
        {
          headers: { 'Authorization': `Bearer ${token}` },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setTasks(data.items || []);
        setTotalTasks(data.total || 0);
        setDateRange({
          from: data.date_from,
          to: data.date_to,
        });
        setError(null);
      } else {
        const errorData = await response.json();
        setError(errorData.detail || 'Failed to fetch task history');
      }
    } catch (err) {
      setError(err.message || 'Failed to fetch task history');
      console.error('Error fetching task history:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (filterName, value) => {
    if (filterName === 'branch_id' || filterName === 'team_id') {
      setEmployeeSearch('');
    }

    setFilters(prev => ({
      ...prev,
      [filterName]: value || null,
      ...(filterName === 'branch_id' ? { team_id: null, employee_id: null } : {}),
      ...(filterName === 'team_id' ? { employee_id: null } : {}),
    }));
    setCurrentPage(1); // Reset to first page
  };

  const normalizeText = (value) => (value || '').trim().toLowerCase();

  const getAvailableTeams = () => {
    const teams = filterOptions.teams || [];

    if (userRole === 'admin' && filters.branch_id) {
      return teams.filter(team => String(team.branch_id) === String(filters.branch_id));
    }

    return teams;
  };

  const getAvailableEmployees = () => {
    const employees = filterOptions.employees || [];

    return employees.filter(emp => {
      if (filters.branch_id && emp.branch_id && String(emp.branch_id) !== String(filters.branch_id)) {
        return false;
      }

      if (filters.team_id && emp.team_id && String(emp.team_id) !== String(filters.team_id)) {
        return false;
      }

      return true;
    });
  };

  const handleEmployeeSearchChange = (value) => {
    const availableEmployees = getAvailableEmployees();
    const exactMatch = availableEmployees.find(
      emp => normalizeText(emp.full_name) === normalizeText(value)
    );

    setEmployeeSearch(value);
    setShowEmployeeSuggestions(true);
    setFilters(prev => ({
      ...prev,
      employee_id: exactMatch ? exactMatch.id : null,
    }));
    setCurrentPage(1);
  };

  const handleEmployeeSelect = (employee) => {
    setEmployeeSearch(employee.full_name || '');
    setShowEmployeeSuggestions(false);
    handleFilterChange('employee_id', employee.id);
  };

  const handleResetFilters = () => {
    setFilters({
      employee_id: null,
      branch_id: null,
      team_id: null,
      task_date: null,
    });
    setEmployeeSearch('');
    setShowEmployeeSuggestions(false);
    setCurrentPage(1);
  };

  const getStatusBadgeClass = (state) => {
    switch (state) {
      case 'New':
        return 'status-badge status-new';
      case 'In Progress':
        return 'status-badge status-in-progress';
      case 'Resolved':
        return 'status-badge status-resolved';
      case 'Closed':
        return 'status-badge status-closed';
      case 'On Hold':
        return 'status-badge status-on-hold';
      case 'Not Completed':
        return 'status-badge status-not-completed';
      case 'Reopened':
        return 'status-badge status-reopened';
      case 'Canceled':
        return 'status-badge status-canceled';
      default:
        return 'status-badge';
    }
  };

  const totalPages = Math.ceil(totalTasks / PAGE_SIZE);
  const availableTeams = getAvailableTeams();
  const availableEmployees = getAvailableEmployees();
  const employeeSuggestions = availableEmployees
    .filter(emp => normalizeText(emp.full_name).includes(normalizeText(employeeSearch)))
    .slice(0, 8);
  const getCompletionRemark = (remark) => (
    typeof remark === 'string' ? remark.trim() : remark
  );

  const renderEmployeeNameFilter = () => (
    <div className="filter-group employee-name-filter">
      <label>Employee Name</label>
      <div className="employee-autocomplete">
        <input
          type="text"
          value={employeeSearch}
          onChange={(e) => handleEmployeeSearchChange(e.target.value)}
          onFocus={() => setShowEmployeeSuggestions(true)}
          onBlur={() => setTimeout(() => setShowEmployeeSuggestions(false), 150)}
          placeholder="Type employee name..."
          autoComplete="off"
          className="employee-autocomplete-input"
        />
        {showEmployeeSuggestions && employeeSuggestions.length > 0 && (
          <div className="employee-suggestions" role="listbox">
            {employeeSuggestions.map(emp => (
              <button
                key={emp.id}
                type="button"
                className="employee-suggestion"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleEmployeeSelect(emp)}
              >
                <span>{emp.full_name}</span>
                {emp.role && <small>{emp.role}</small>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <motion.div
      className="admin-container task-history-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="admin-header">
        <h1>📜 Task History</h1>
        <p style={{ fontSize: '13px', color: '#9ca3af', margin: '5px 0 0 0' }}>
          Last 3 calendar months ({dateRange.from} to {dateRange.to})
        </p>
      </div>

      {error && (
        <motion.div
          className="error-message"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {error}
        </motion.div>
      )}

      {/* FILTERS */}
      <div className="filter-section">
        {userRole === 'team-lead' && (
          <>
            {renderEmployeeNameFilter()}
          </>
        )}

        {userRole === 'branch-manager' && (
          <>
            <div className="filter-group">
              <label>Team</label>
              <select
                value={filters.team_id || ''}
                onChange={(e) => handleFilterChange('team_id', e.target.value)}
              >
                <option value="">All Teams</option>
                {availableTeams.map(team => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>

            {renderEmployeeNameFilter()}
          </>
        )}

        {userRole === 'admin' && (
          <>
            <div className="filter-group">
              <label>Branch</label>
              <select
                value={filters.branch_id || ''}
                onChange={(e) => handleFilterChange('branch_id', e.target.value)}
              >
                <option value="">All Branches</option>
                {filterOptions.branches?.map(branch => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label>Team</label>
              <select
                value={filters.team_id || ''}
                onChange={(e) => handleFilterChange('team_id', e.target.value)}
              >
                <option value="">All Teams</option>
                {availableTeams.map(team => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>

            {renderEmployeeNameFilter()}
          </>
        )}

        {/* Date Filter (all roles) */}
        <div className="filter-group">
          <label>Date</label>
          <input
            type="date"
            value={filters.task_date || ''}
            onChange={(e) => handleFilterChange('task_date', e.target.value)}
          />
        </div>

        {/* Reset Button */}
        <motion.button
          className="btn-sm btn-secondary"
          onClick={handleResetFilters}
          style={{ marginTop: '22px' }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          Reset Filters
        </motion.button>
      </div>

      {/* TASK TABLE */}
      <div className="users-table-container">
        {loading ? (
          <div className="loading">Loading task history...</div>
        ) : tasks.length === 0 ? (
          <div className="no-data">No task history found for the selected filters.</div>
        ) : (
          <>
            <div className="task-history-table-wrapper">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>Task Title</th>
                    <th>Task Type</th>
                    <th className={userRole === 'admin' ? '' : 'hide-column'}>Branch</th>
                    <th className={userRole === 'admin' || userRole === 'branch-manager' ? '' : 'hide-column'}>Team</th>
                    <th>Assigned Employee</th>
                    <th>Assigned By</th>
                    <th>Task Date</th>
                    <th>Status</th>
                    <th>Start Time</th>
                    <th>End Time</th>
                    <th>Time Taken</th>
                    <th className="completion-remark-column">Completion Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const completionRemark = getCompletionRemark(task.completion_remark);

                    return (
                      <tr key={task.id}>
                        <td title={task.title}>{task.title || task.short_description}</td>
                        <td>{task.task_type}</td>
                        <td className={userRole === 'admin' ? '' : 'hide-column'}>{task.branch_name || '-'}</td>
                        <td className={userRole === 'admin' || userRole === 'branch-manager' ? '' : 'hide-column'}>{task.team_name || '-'}</td>
                        <td>{task.assigned_to || 'Unassigned'}</td>
                        <td>{task.assigned_by || '-'}</td>
                        <td>{task.task_date || '-'}</td>
                        <td>
                          <span className={getStatusBadgeClass(task.state)}>
                            {task.state}
                          </span>
                        </td>
                        <td>{formatDateTime(task.start_time)}</td>
                        <td>{formatDateTime(task.end_time)}</td>
                        <td>{formatDuration(task.actual_time_taken_seconds) || '-'}</td>
                        <td
                          className="completion-remark-cell"
                          title={completionRemark || ''}
                        >
                          {completionRemark || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* PAGINATION */}
            <div
              style={{
                padding: '15px',
                textAlign: 'center',
                color: '#9ca3af',
                fontSize: '13px',
                borderTop: '1px solid rgba(204, 255, 0, 0.15)',
              }}
            >
              Showing {tasks.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0} to{' '}
              {Math.min(currentPage * PAGE_SIZE, totalTasks)} of {totalTasks} tasks
              {' | Page '}
              <strong>{currentPage}</strong> of <strong>{totalPages || 1}</strong>
              <div style={{ marginTop: '10px' }}>
                <motion.button
                  className="btn-sm btn-secondary"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  style={{ marginRight: '5px' }}
                  whileHover={{ scale: 1.05 }}
                >
                  ← Previous
                </motion.button>
                <motion.button
                  className="btn-sm btn-secondary"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage >= totalPages}
                  whileHover={{ scale: 1.05 }}
                >
                  Next →
                </motion.button>
              </div>
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
};

export default TaskHistory;
