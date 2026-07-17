import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatDateTime, formatDuration } from '../utils/dateUtils';
import { hasAdminAccess, normalizeRole } from '../utils/roleHelper';
import '../styles/employee-performance.css';

const API_BASE = 'http://localhost:8000/api';

const EmployeePerformance = () => {
  const { user, token } = useAuth();
  const isAdminOrHR = hasAdminAccess(user);
  const isBranchManager = normalizeRole(user?.role) === 'BRANCH_MANAGER';
  const canViewPerformance = isAdminOrHR || isBranchManager;

  const [employees, setEmployees] = useState([]);
  const [branches, setBranches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedTeam, setSelectedTeam] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [performance, setPerformance] = useState(null);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [performanceLoading, setPerformanceLoading] = useState(false);
  const [error, setError] = useState(null);

  const authHeaders = useMemo(() => ({
    Authorization: `Bearer ${token}`,
  }), [token]);

  const fetchFilterOptions = useCallback(async () => {
    if (!token || !canViewPerformance) {
      return;
    }

    const branchEndpoint = isAdminOrHR ? `${API_BASE}/branches/` : `${API_BASE}/branches/active`;
    const teamEndpoint = isAdminOrHR ? `${API_BASE}/teams/` : `${API_BASE}/teams/active`;

    const [branchResponse, teamResponse] = await Promise.all([
      fetch(branchEndpoint, { headers: authHeaders }),
      fetch(teamEndpoint, { headers: authHeaders }),
    ]);

    const branchData = await branchResponse.json().catch(() => []);
    const teamData = await teamResponse.json().catch(() => []);

    if (!branchResponse.ok) {
      throw new Error(branchData.detail || 'Failed to load branches');
    }

    if (!teamResponse.ok) {
      throw new Error(teamData.detail || 'Failed to load teams');
    }

    const visibleBranches = Array.isArray(branchData) ? branchData : [];
    const visibleTeams = Array.isArray(teamData) ? teamData : [];

    if (isBranchManager && user?.branch_id) {
      setBranches(visibleBranches.filter(branch => Number(branch.id) === Number(user.branch_id)));
      setTeams(visibleTeams.filter(team => Number(team.branch_id) === Number(user.branch_id)));
      return;
    }

    setBranches(visibleBranches);
    setTeams(visibleTeams);
  }, [authHeaders, canViewPerformance, isAdminOrHR, isBranchManager, token, user?.branch_id]);

  const fetchEmployees = useCallback(async () => {
    if (!token || !canViewPerformance) {
      return;
    }

    const response = await fetch(`${API_BASE}/task-analysis/employees`, {
      headers: authHeaders,
    });

    const data = await response.json().catch(() => []);
    if (!response.ok) {
      throw new Error(data.detail || 'Failed to load employees');
    }

    setEmployees(Array.isArray(data) ? data : []);
  }, [authHeaders, canViewPerformance, token]);

  const fetchPageData = useCallback(async () => {
    if (!token || !canViewPerformance) {
      setEmployeesLoading(false);
      return;
    }

    try {
      setEmployeesLoading(true);
      setError(null);
      await Promise.all([fetchFilterOptions(), fetchEmployees()]);
    } catch (err) {
      setError(err.message || 'Failed to load employees');
    } finally {
      setEmployeesLoading(false);
    }
  }, [canViewPerformance, fetchEmployees, fetchFilterOptions, token]);

  useEffect(() => {
    fetchPageData();
  }, [fetchPageData]);

  const branchOptions = useMemo(() => {
    const map = new Map();
    branches.forEach(branch => {
      if (branch.id) {
        map.set(branch.id, {
          id: branch.id,
          name: branch.name || 'N/A',
        });
      }
    });
    employees.forEach(employee => {
      if (employee.branch_id) {
        map.set(employee.branch_id, {
          id: employee.branch_id,
          name: employee.branch_name || 'N/A',
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [branches, employees]);

  const teamOptions = useMemo(() => {
    const map = new Map();
    teams
      .filter(team => !selectedBranch || Number(team.branch_id) === Number(selectedBranch))
      .forEach(team => {
        if (team.id) {
          map.set(team.id, {
            id: team.id,
            name: team.name || 'N/A',
            branch_id: team.branch_id,
          });
        }
      });
    employees
      .filter(employee => !selectedBranch || Number(employee.branch_id) === Number(selectedBranch))
      .forEach(employee => {
        if (employee.team_id) {
          map.set(employee.team_id, {
            id: employee.team_id,
            name: employee.team_name || 'N/A',
            branch_id: employee.branch_id,
          });
        }
      });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, selectedBranch, teams]);

  const filteredEmployees = useMemo(() => {
    const search = employeeSearch.trim().toLowerCase();
    return employees.filter(employee => {
      const matchesBranch = !selectedBranch || Number(employee.branch_id) === Number(selectedBranch);
      const matchesTeam = !selectedTeam || Number(employee.team_id) === Number(selectedTeam);
      const matchesSearch = !search
        || employee.full_name.toLowerCase().includes(search)
        || employee.email.toLowerCase().includes(search);
      return matchesBranch && matchesTeam && matchesSearch;
    });
  }, [employeeSearch, employees, selectedBranch, selectedTeam]);

  useEffect(() => {
    if (!filteredEmployees.length) {
      setSelectedEmployeeId('');
      setPerformance(null);
      return;
    }

    const selectedStillVisible = filteredEmployees.some(employee => String(employee.id) === String(selectedEmployeeId));
    if (!selectedEmployeeId || !selectedStillVisible) {
      setSelectedEmployeeId(String(filteredEmployees[0].id));
    }
  }, [filteredEmployees, selectedEmployeeId]);

  const fetchPerformance = useCallback(async () => {
    if (!selectedEmployeeId || !token || !canViewPerformance) {
      return;
    }

    try {
      setPerformanceLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (startDate) params.append('start_date', startDate);
      if (endDate) params.append('end_date', endDate);

      const queryString = params.toString();
      const response = await fetch(
        `${API_BASE}/task-analysis/employee-performance/${selectedEmployeeId}${queryString ? `?${queryString}` : ''}`,
        { headers: authHeaders }
      );

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'Failed to load employee performance');
      }

      setPerformance(data);
    } catch (err) {
      setError(err.message || 'Failed to load employee performance');
      setPerformance(null);
    } finally {
      setPerformanceLoading(false);
    }
  }, [authHeaders, canViewPerformance, endDate, selectedEmployeeId, startDate, token]);

  useEffect(() => {
    fetchPerformance();
  }, [fetchPerformance]);

  const handleResetFilters = () => {
    setSelectedBranch('');
    setSelectedTeam('');
    setEmployeeSearch('');
    setStartDate('');
    setEndDate('');
  };

  const renderTaskRows = (rows, emptyMessage) => {
    if (!rows || rows.length === 0) {
      return (
        <tr>
          <td colSpan="9" className="performance-empty-cell">{emptyMessage}</td>
        </tr>
      );
    }

    return rows.map(row => (
      <tr key={row.task_id}>
        <td>
          <div className="task-title-cell">{row.title}</div>
          <div className="task-number-cell">{row.task_number}</div>
        </td>
        <td>{row.task_type || 'CUSTOM'}</td>
        <td><span className="performance-status">{row.state}</span></td>
        <td>{row.created_by_name || '-'}</td>
        <td>{formatDate(row.task_date || row.created_at)}</td>
        <td>{formatDateTime(row.start_time)}</td>
        <td>{formatDateTime(row.end_time)}</td>
        <td>{formatDuration(row.time_taken_seconds)}</td>
        <td className="remark-cell">{row.completion_remark || '-'}</td>
      </tr>
    ));
  };

  if (!canViewPerformance) {
    return (
      <motion.div className="analysis-container employee-performance-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>Only Admin, HR, and Branch Manager can view employee performance.</p>
        </div>
      </motion.div>
    );
  }

  if (employeesLoading) {
    return (
      <motion.div className="analysis-container employee-performance-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="loading">Loading employee performance...</div>
      </motion.div>
    );
  }

  const summary = performance?.summary;

  return (
    <motion.div
      className="analysis-container employee-performance-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <div className="analysis-header">
        <h1>Employee Performance</h1>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="performance-filters">
        <div className="performance-filter-grid">
          <div className="performance-field">
            <label htmlFor="performanceBranch">Branch</label>
            <select
              id="performanceBranch"
              value={selectedBranch}
              onChange={(event) => {
                setSelectedBranch(event.target.value);
                setSelectedTeam('');
              }}
            >
              <option value="">All Branches</option>
              {branchOptions.map(branch => (
                <option key={branch.id} value={branch.id}>{branch.name}</option>
              ))}
            </select>
          </div>

          <div className="performance-field">
            <label htmlFor="performanceTeam">Team</label>
            <select
              id="performanceTeam"
              value={selectedTeam}
              onChange={(event) => setSelectedTeam(event.target.value)}
            >
              <option value="">All Teams</option>
              {teamOptions.map(team => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>
          </div>

          <div className="performance-field">
            <label htmlFor="performanceEmployeeSearch">Employee Name</label>
            <input
              id="performanceEmployeeSearch"
              type="text"
              value={employeeSearch}
              onChange={(event) => setEmployeeSearch(event.target.value)}
              placeholder="Search employee"
            />
          </div>

          <div className="performance-field">
            <label htmlFor="performanceEmployee">Employee</label>
            <select
              id="performanceEmployee"
              value={selectedEmployeeId}
              onChange={(event) => setSelectedEmployeeId(event.target.value)}
            >
              {filteredEmployees.length === 0 ? (
                <option value="">No employee found</option>
              ) : (
                filteredEmployees.map(employee => (
                  <option key={employee.id} value={employee.id}>
                    {employee.full_name} - {employee.team_name || 'N/A'}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="performance-field">
            <label htmlFor="performanceStartDate">From Date</label>
            <input
              id="performanceStartDate"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>

          <div className="performance-field">
            <label htmlFor="performanceEndDate">To Date</label>
            <input
              id="performanceEndDate"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
        </div>

        <div className="performance-actions">
          <button type="button" className="performance-primary-btn" onClick={fetchPerformance} disabled={!selectedEmployeeId || performanceLoading}>
            {performanceLoading ? 'Loading...' : 'Refresh'}
          </button>
          <button type="button" className="performance-secondary-btn" onClick={handleResetFilters}>
            Reset
          </button>
        </div>
      </section>

      {performanceLoading && <div className="loading compact">Loading report...</div>}

      {!performanceLoading && !performance && (
        <div className="no-data">No performance data found</div>
      )}

      {!performanceLoading && performance && (
        <>
          <section className="employee-strip">
            <div>
              <span className="employee-strip-label">Employee</span>
              <strong>{performance.employee.full_name}</strong>
            </div>
            <div>
              <span className="employee-strip-label">Email</span>
              <strong>{performance.employee.email}</strong>
            </div>
            <div>
              <span className="employee-strip-label">Branch</span>
              <strong>{performance.employee.branch_name || 'N/A'}</strong>
            </div>
            <div>
              <span className="employee-strip-label">Team</span>
              <strong>{performance.employee.team_name || 'N/A'}</strong>
            </div>
          </section>

          {summary && (
            <section className="performance-summary-grid">
              <div className="performance-metric">
                <span>Total Tasks</span>
                <strong>{summary.total_tasks}</strong>
              </div>
              <div className="performance-metric">
                <span>Completed</span>
                <strong>{summary.completed_tasks}</strong>
              </div>
              <div className="performance-metric">
                <span>In Progress</span>
                <strong>{summary.in_progress_tasks}</strong>
              </div>
              <div className="performance-metric">
                <span>Not Completed</span>
                <strong>{summary.not_completed_tasks || 0}</strong>
              </div>
              <div className="performance-metric">
                <span>Total Time</span>
                <strong>{formatDuration(summary.total_time_seconds)}</strong>
              </div>
              <div className="performance-metric">
                <span>Average Time</span>
                <strong>{formatDuration(summary.average_time_seconds)}</strong>
              </div>
              <div className="performance-metric">
                <span>Longest Task</span>
                <strong>{formatDuration(summary.longest_task_seconds)}</strong>
              </div>
              <div className="performance-metric">
                <span>Repeated Tasks</span>
                <strong>{summary.repeated_task_groups}</strong>
              </div>
              <div className="performance-metric">
                <span>Tasks With Time</span>
                <strong>{summary.tasks_with_time}</strong>
              </div>
            </section>
          )}

          <section className="performance-panel">
            <div className="performance-panel-header">
              <h2>Per Task Time</h2>
              <span>{performance.task_times.length} tasks</span>
            </div>
            <div className="performance-table-wrap">
              <table className="performance-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Assigned By</th>
                    <th>Task Date</th>
                    <th>Start Time</th>
                    <th>End Time</th>
                    <th>Time Taken</th>
                    <th>Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {renderTaskRows(performance.task_times, 'No tasks found')}
                </tbody>
              </table>
            </div>
          </section>

          <section className="performance-panel">
            <div className="performance-panel-header">
              <h2>Repeat Task Analysis</h2>
              <span>{performance.repeat_analysis.length} task groups</span>
            </div>
            <div className="performance-table-wrap">
              <table className="performance-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Type</th>
                    <th>Repeat Count</th>
                    <th>Completed</th>
                    <th>Total Time</th>
                    <th>Average Time</th>
                    <th>Max Time</th>
                    <th>Last Task</th>
                  </tr>
                </thead>
                <tbody>
                  {performance.repeat_analysis.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="performance-empty-cell">No repeat task data found</td>
                    </tr>
                  ) : (
                    performance.repeat_analysis.map(row => (
                      <tr key={`${row.title}-${row.task_type}`}>
                        <td>{row.title}</td>
                        <td>{row.task_type || 'CUSTOM'}</td>
                        <td><span className={row.repeat_count > 1 ? 'repeat-badge active' : 'repeat-badge'}>{row.repeat_count}x</span></td>
                        <td>{row.completed_count}</td>
                        <td>{formatDuration(row.total_time_seconds)}</td>
                        <td>{formatDuration(row.average_time_seconds)}</td>
                        <td>{formatDuration(row.max_time_seconds)}</td>
                        <td>{formatDateTime(row.last_task_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="performance-panel">
            <div className="performance-panel-header">
              <h2>Highest Time Tasks</h2>
              <span>Top {performance.slowest_tasks.length}</span>
            </div>
            <div className="performance-table-wrap">
              <table className="performance-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Assigned By</th>
                    <th>Task Date</th>
                    <th>Start Time</th>
                    <th>End Time</th>
                    <th>Time Taken</th>
                    <th>Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {renderTaskRows(performance.slowest_tasks, 'No timed tasks found')}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </motion.div>
  );
};

export default EmployeePerformance;
