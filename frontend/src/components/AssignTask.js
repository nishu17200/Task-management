import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Pencil, Save, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { hasAdminAccess, normalizeRole } from '../utils/roleHelper';
import { formatDate } from '../utils/dateUtils';
import '../styles/assign-task.css';

const AssignTask = () => {
  const { user, token } = useAuth();
  const [branches, setBranches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [repeatableTasks, setRepeatableTasks] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [selectedRepeatableTaskIds, setSelectedRepeatableTaskIds] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [taskCreationType, setTaskCreationType] = useState('addRepeated');
  const [dueDate, setDueDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingRepeatables, setLoadingRepeatables] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');

  const [formData, setFormData] = useState({
    title: '',
    description: '',
  });

  const [addRepeatedForm, setAddRepeatedForm] = useState({
    assigned_to_id: '',
    name: '',
    description: '',
  });
  const [editingRepeatedTaskId, setEditingRepeatedTaskId] = useState(null);
  const [editRepeatedForm, setEditRepeatedForm] = useState({
    name: '',
    description: '',
  });
  const [savingRepeatedEdit, setSavingRepeatedEdit] = useState(false);

  const [userInfo, setUserInfo] = useState({
    branch_id: '',
    branch_name: 'N/A',
    team_id: '',
    team_name: 'N/A',
  });

  const normalizedRole = normalizeRole(user?.role);
  const isAdmin = hasAdminAccess(user);
  const isBranchManager = normalizedRole === 'BRANCH_MANAGER';
  const isTeamLead = normalizedRole === 'TEAM_LEAD';
  const isScopedTeamLead = isTeamLead && !isAdmin && !isBranchManager;
  const canAssignTasks = isAdmin || isBranchManager || isScopedTeamLead;

  const selectedEmployee = useMemo(
    () => employees.find((employee) => Number(employee.id) === Number(selectedEmployeeId)),
    [employees, selectedEmployeeId]
  );

  const selectedTeam = useMemo(
    () => teams.find((team) => Number(team.id) === Number(selectedTeamId)),
    [teams, selectedTeamId]
  );

  useEffect(() => {
    fetchData();
  }, [token, normalizedRole]);

  useEffect(() => {
    if (!token || !isAdmin) return;

    setSelectedTeamId('');
    setEmployees([]);
    setTasks([]);
    setSelectedEmployeeId('');
    setRepeatableTasks([]);
    setSelectedRepeatableTaskIds([]);
    setAddRepeatedForm((prev) => ({ ...prev, assigned_to_id: '' }));

    if (selectedBranchId) {
      fetchTeamsByBranch(selectedBranchId);
    } else {
      setTeams([]);
    }
  }, [selectedBranchId, token, isAdmin]);

  useEffect(() => {
    if (!token) return;

    if ((isAdmin || isBranchManager) && selectedTeamId) {
      fetchEmployees({ branchId: selectedBranchId, teamId: selectedTeamId });
      fetchScopedTasks({ branchId: selectedBranchId, teamId: selectedTeamId });
    } else if (isAdmin || isBranchManager) {
      setEmployees([]);
      setTasks([]);
      setSelectedEmployeeId('');
      setRepeatableTasks([]);
      setSelectedRepeatableTaskIds([]);
      setAddRepeatedForm((prev) => ({ ...prev, assigned_to_id: '' }));
    }
  }, [selectedTeamId, selectedBranchId, token, isAdmin, isBranchManager]);

  useEffect(() => {
    if (selectedEmployeeId) {
      fetchEmployeeRepeatableTasks(selectedEmployeeId);
      setAddRepeatedForm((prev) => ({
        ...prev,
        assigned_to_id: selectedEmployeeId,
      }));
    } else {
      setRepeatableTasks([]);
    }
    setSelectedRepeatableTaskIds([]);
    cancelRepeatedTaskEdit();
  }, [selectedEmployeeId]);

  const fetchData = async () => {
    if (!token) return;

    try {
      setLoading(true);
      setError(null);

      const info = await fetchUserInfo();

      if (!canAssignTasks) {
        return;
      }

      if (isAdmin) {
        await fetchBranches();
      } else if (isBranchManager) {
        const branchId = info?.branch_id || user?.branch_id || '';
        setSelectedBranchId(branchId ? String(branchId) : '');
        await fetchBranchManagerTeams();
      } else if (isScopedTeamLead) {
        setSelectedBranchId(info?.branch_id ? String(info.branch_id) : '');
        setSelectedTeamId(info?.team_id ? String(info.team_id) : '');
        await Promise.all([
          fetchEmployees(),
          fetchScopedTasks(),
        ]);
      }
    } catch (err) {
      setError('Failed to load page data');
      console.error('Error loading data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchBranches = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/branches/active', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch branches');
      }

      const data = await response.json();
      setBranches(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching branches:', err);
      setBranches([]);
      setError(err.message || 'Failed to load branches');
    }
  };

  const fetchTeamsByBranch = async (branchId) => {
    if (!branchId) {
      setTeams([]);
      return;
    }

    try {
      const response = await fetch(`http://localhost:8000/api/teams/by-branch/${branchId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch teams');
      }

      const data = await response.json();
      setTeams(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching teams:', err);
      setTeams([]);
      setError(err.message || 'Failed to load teams');
    }
  };

  const fetchBranchManagerTeams = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/branch-manager/teams?is_active=true', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch branch teams');
      }

      const data = await response.json();
      setTeams(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching branch teams:', err);
      setTeams([]);
      setError(err.message || 'Failed to load branch teams');
    }
  };

  const fetchEmployees = async ({ branchId, teamId } = {}) => {
    try {
      const params = new URLSearchParams();
      if (branchId) params.append('branch_id', branchId);
      if (teamId) params.append('team_id', teamId);

      const query = params.toString();
      const response = await fetch(
        `http://localhost:8000/api/tasks/team-employees${query ? `?${query}` : ''}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('You do not have permission to assign tasks');
        }
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || 'Failed to fetch employees');
      }

      const data = await response.json();
      const employeeList = Array.isArray(data) ? data : [];
      const teamLeadSelfOption = {
        id: user?.id,
        full_name: user?.full_name || 'Me',
        email: user?.email || '',
        role: 'Team Lead',
        branch_id: user?.branch_id || userInfo.branch_id || selectedBranchId,
        team_id: user?.team_id || userInfo.team_id || selectedTeamId,
      };

      const finalEmployeeList = isScopedTeamLead && teamLeadSelfOption.id
        ? [
            employeeList.find((employee) => Number(employee.id) === Number(teamLeadSelfOption.id)) || teamLeadSelfOption,
            ...employeeList.filter((employee) => Number(employee.id) !== Number(teamLeadSelfOption.id)),
          ]
        : employeeList;

      setEmployees(finalEmployeeList);

      if (finalEmployeeList.length > 0) {
        setSelectedEmployeeId(String(finalEmployeeList[0].id));
        setAddRepeatedForm((prev) => ({
          ...prev,
          assigned_to_id: String(finalEmployeeList[0].id),
        }));
      } else {
        setSelectedEmployeeId('');
        setAddRepeatedForm((prev) => ({
          ...prev,
          assigned_to_id: '',
        }));
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
      setEmployees([]);
      setSelectedEmployeeId('');
      setError(err.message);
    }
  };

  const fetchEmployeeRepeatableTasks = async (employeeId) => {
    if (!employeeId) return;

    try {
      setLoadingRepeatables(true);
      const response = await fetch(`http://localhost:8000/api/repeatable-tasks?assigned_to_id=${employeeId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || 'Failed to fetch repeated tasks');
      }

      const data = await response.json();
      setRepeatableTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch employee repeated tasks:', err);
      setRepeatableTasks([]);
      setError(err.message || 'Failed to load repeated tasks');
    } finally {
      setLoadingRepeatables(false);
    }
  };

  const fetchScopedTasks = async ({ branchId, teamId } = {}) => {
    try {
      const params = new URLSearchParams();

      let url = 'http://localhost:8000/api/tasks/team';
      if (!isScopedTeamLead) {
        if (!teamId) {
          setTasks([]);
          return;
        }
        url = 'http://localhost:8000/api/tasks';
        params.append('current_day', 'true');
        if (branchId) params.append('branch_id', branchId);
        params.append('team_id', teamId);
      }

      const query = params.toString();
      const response = await fetch(`${url}${query ? `?${query}` : ''}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('You do not have permission to view these tasks');
        }
        throw new Error('Failed to fetch tasks');
      }

      const data = await response.json();
      setTasks(data || []);
    } catch (err) {
      console.error('Error fetching tasks:', err);
      setTasks([]);
    }
  };

  const fetchUserInfo = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/users/me', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setUserInfo({
          branch_id: data.branch_id || '',
          branch_name: data.branch_name || 'N/A',
          team_id: data.team_id || '',
          team_name: data.team_name || 'N/A',
        });
        return data;
      }
    } catch (err) {
      console.error('Error fetching user info:', err);
    }

    return null;
  };

  const handleBranchChange = (e) => {
    setError(null);
    setSuccessMessage('');
    setSelectedBranchId(e.target.value);
  };

  const handleTeamChange = (e) => {
    setError(null);
    setSuccessMessage('');
    setSelectedTeamId(e.target.value);
  };

  const handleEmployeeChange = (e) => {
    setSelectedEmployeeId(e.target.value);
    setAddRepeatedForm((prev) => ({
      ...prev,
      assigned_to_id: e.target.value || prev.assigned_to_id,
    }));
  };

  const handleTaskModeChange = (e) => {
    setTaskCreationType(e.target.value);
    setError(null);
    setSuccessMessage('');
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleAddRepeatedInputChange = (e) => {
    const { name, value } = e.target;
    setAddRepeatedForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleEditRepeatedInputChange = (e) => {
    const { name, value } = e.target;
    setEditRepeatedForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const startRepeatedTaskEdit = (task) => {
    setError(null);
    setSuccessMessage('');
    setEditingRepeatedTaskId(task.id);
    setEditRepeatedForm({
      name: task.name || '',
      description: task.description || '',
    });
  };

  const cancelRepeatedTaskEdit = () => {
    setEditingRepeatedTaskId(null);
    setEditRepeatedForm({
      name: '',
      description: '',
    });
  };

  const toggleRepeatableTask = (taskId) => {
    setSelectedRepeatableTaskIds((prev) => {
      const id = Number(taskId);
      return prev.includes(id)
        ? prev.filter((selectedId) => selectedId !== id)
        : [...prev, id];
    });
  };

  const toggleAllRepeatableTasks = () => {
    if (selectedRepeatableTaskIds.length === repeatableTasks.length) {
      setSelectedRepeatableTaskIds([]);
      return;
    }
    setSelectedRepeatableTaskIds(repeatableTasks.map((task) => task.id));
  };

  const addEmployeeRepeatedTask = async () => {
    if (!addRepeatedForm.assigned_to_id) {
      setError('Please select employee');
      return false;
    }

    if (!addRepeatedForm.name.trim()) {
      setError('Repeated task title is required');
      return false;
    }

    const response = await fetch('http://localhost:8000/api/repeatable-tasks/employee', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        assigned_to_id: Number(addRepeatedForm.assigned_to_id),
        name: addRepeatedForm.name.trim(),
        description: addRepeatedForm.description.trim() || addRepeatedForm.name.trim(),
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.detail || 'Failed to add repeated task');
    }

    setSuccessMessage('Repeated task added for selected employee');
    setAddRepeatedForm((prev) => ({
      ...prev,
      name: '',
      description: '',
    }));

    if (String(addRepeatedForm.assigned_to_id) === String(selectedEmployeeId)) {
      await fetchEmployeeRepeatableTasks(selectedEmployeeId);
    }

    return true;
  };

  const updateEmployeeRepeatedTask = async () => {
    if (!editingRepeatedTaskId) {
      return false;
    }

    if (!editRepeatedForm.name.trim()) {
      setError('Repeated task title is required');
      return false;
    }

    try {
      setSavingRepeatedEdit(true);
      setError(null);

      const response = await fetch(`http://localhost:8000/api/repeatable-tasks/employee/${editingRepeatedTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editRepeatedForm.name.trim(),
          description: editRepeatedForm.description.trim(),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.detail || 'Failed to update repeated task');
      }

      setRepeatableTasks((prev) =>
        prev
          .map((task) => (Number(task.id) === Number(data.id) ? { ...task, ...data } : task))
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
      );
      setSuccessMessage('Repeated task updated');
      cancelRepeatedTaskEdit();

      if (selectedEmployeeId) {
        await fetchEmployeeRepeatableTasks(selectedEmployeeId);
      }

      return true;
    } catch (err) {
      setError(err.message || 'Failed to update repeated task');
      console.error('Error updating repeated task:', err);
      return false;
    } finally {
      setSavingRepeatedEdit(false);
    }
  };

  const assignTask = async ({ title, description, assignedToId, scheduledDate, taskType = 'CUSTOM' }) => {
    const response = await fetch('http://localhost:8000/api/tasks/assign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title,
        description,
        assigned_to_id: Number(assignedToId),
        scheduled_date: `${scheduledDate}T00:00:00Z`,
        task_type: taskType,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.detail || 'Failed to assign task');
    }
    return data;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if ((isAdmin || isBranchManager) && !selectedTeamId) {
        setError('Please select team first');
        return;
      }

      if (taskCreationType === 'addRepeated') {
        await addEmployeeRepeatedTask();
        return;
      }

      if (!selectedEmployeeId) {
        setError('Please select employee first');
        return;
      }

      if (!dueDate) {
        setError('Please select scheduled date');
        return;
      }

      if (taskCreationType === 'repeat') {
        if (selectedRepeatableTaskIds.length === 0) {
          setError('Please select at least one repeated task');
          return;
        }

        const selectedTasks = repeatableTasks.filter((task) => selectedRepeatableTaskIds.includes(task.id));
        for (const task of selectedTasks) {
          await assignTask({
            title: task.name,
            description: task.description || task.name,
            assignedToId: selectedEmployeeId,
            scheduledDate: dueDate,
            taskType: 'REPEAT',
          });
        }

        setSuccessMessage(`${selectedTasks.length} repeated task${selectedTasks.length > 1 ? 's' : ''} assigned to ${selectedEmployee?.full_name || 'employee'}`);
        setSelectedRepeatableTaskIds([]);
        setDueDate('');
      } else {
        if (!formData.title.trim()) {
          setError('Task title is required');
          return;
        }

        if (!formData.description.trim()) {
          setError('Description is required');
          return;
        }

        await assignTask({
          title: formData.title.trim(),
          description: formData.description.trim(),
          assignedToId: selectedEmployeeId,
          scheduledDate: dueDate,
          taskType: 'CUSTOM',
        });

        setSuccessMessage(`Task assigned to ${selectedEmployee?.full_name || 'employee'}`);
        setFormData({ title: '', description: '' });
        setDueDate('');
      }

      setTimeout(() => setSuccessMessage(''), 3000);
      await fetchScopedTasks({ branchId: selectedBranchId, teamId: selectedTeamId });
    } catch (err) {
      setError(err.message || 'Failed to save task');
      console.error('Error saving task:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusDisplay = (status) => {
    const statusMap = {
      New: 'New',
      'In Progress': 'In Progress',
      Completed: 'Completed',
      Resolved: 'Resolved',
      Closed: 'Closed',
    };
    return statusMap[status] || status;
  };

  if (loading) {
    return (
      <motion.div className="assign-task-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="loading">Loading...</div>
      </motion.div>
    );
  }

  if (!canAssignTasks) {
    return (
      <motion.div className="assign-task-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>Only Admin, Branch Manager, and Team Lead users can assign tasks.</p>
        </div>
      </motion.div>
    );
  }

  const headingCopy = isAdmin
    ? 'Assign tasks to employees across any branch and team'
    : isBranchManager
    ? 'Assign tasks to employees in your branch'
    : 'Assign repeated or one-time tasks to your team members';

  return (
    <motion.div
      className="assign-task-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="assign-task-header">
        <h1>Assign Task</h1>
        <p>{headingCopy}</p>
      </div>

      {successMessage && (
        <motion.div className="success-message" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
          {successMessage}
        </motion.div>
      )}

      {error && (
        <motion.div className="error-message" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
          {error}
        </motion.div>
      )}

      <div className="assign-task-content">
        <motion.div
          className="assign-form-section"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <h2>Create Task Assignment</h2>

          <form onSubmit={handleSubmit}>
            <div className="assign-context-grid">
              <div className="form-group">
                <label htmlFor="branch">Branch</label>
                {isAdmin ? (
                  <select id="branch" value={selectedBranchId} onChange={handleBranchChange} required>
                    <option value="">Select branch</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input id="branch" type="text" value={userInfo.branch_name} readOnly className="read-only" />
                )}
              </div>

              <div className="form-group">
                <label htmlFor="team">Team</label>
                {isScopedTeamLead ? (
                  <input id="team" type="text" value={userInfo.team_name} readOnly className="read-only" />
                ) : (
                  <select
                    id="team"
                    value={selectedTeamId}
                    onChange={handleTeamChange}
                    disabled={isAdmin ? !selectedBranchId || teams.length === 0 : teams.length === 0}
                    required
                  >
                    <option value="">
                      {isAdmin && !selectedBranchId ? 'Select branch first' : 'Select team'}
                    </option>
                    {teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="form-group employee-first-field">
              <label htmlFor="selectedEmployee">Employee / Team Lead *</label>
              <select
                id="selectedEmployee"
                value={selectedEmployeeId}
                onChange={handleEmployeeChange}
                disabled={employees.length === 0}
                required={taskCreationType !== 'addRepeated'}
              >
                <option value="">
                  {isAdmin || isBranchManager ? 'Select team first' : 'Select employee first'}
                </option>
                {employees.length === 0 ? (
                  <option disabled>No employee or team lead found</option>
                ) : (
                  employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.full_name} ({employee.email}){employee.role ? ` - ${employee.role}` : ''}
                    </option>
                  ))
                )}
              </select>
              <small>Repeated tasks below are loaded according to this selected user.</small>
            </div>

            <div className="form-group">
              <label htmlFor="taskMode">Task Option *</label>
              <select id="taskMode" value={taskCreationType} onChange={handleTaskModeChange}>
                <option value="addRepeated">Add Repeated Task</option>
                <option value="repeat">Assign Repeated Task</option>
                <option value="oneTime">One Time Task</option>
              </select>
            </div>

            {taskCreationType === 'addRepeated' && (
              <div className="add-repeat-panel">
                <div className="form-group">
                  <label htmlFor="addRepeatedEmployee">Employee / Team Lead *</label>
                  <select
                    id="addRepeatedEmployee"
                    name="assigned_to_id"
                    value={addRepeatedForm.assigned_to_id}
                    onChange={handleAddRepeatedInputChange}
                    required
                  >
                    <option value="">Select employee</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.full_name} ({employee.email}){employee.role ? ` - ${employee.role}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="repeatedTaskName">Repeated Task Title *</label>
                  <input
                    id="repeatedTaskName"
                    name="name"
                    type="text"
                    value={addRepeatedForm.name}
                    onChange={handleAddRepeatedInputChange}
                    placeholder="Write task title for this employee"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="repeatedTaskDescription">Description</label>
                  <textarea
                    id="repeatedTaskDescription"
                    name="description"
                    value={addRepeatedForm.description}
                    onChange={handleAddRepeatedInputChange}
                    placeholder="Optional details for this repeated task"
                    rows={3}
                  />
                </div>
              </div>
            )}

            {taskCreationType === 'repeat' && (
              <>
                <div className="repeat-task-panel">
                  <div className="repeat-task-panel-header">
                    <div>
                      <h3>{selectedEmployee ? `${selectedEmployee.full_name}'s Repeated Tasks` : 'Repeated Tasks'}</h3>
                      <p>Select one or multiple tasks to assign together.</p>
                    </div>
                    {repeatableTasks.length > 0 && (
                      <button type="button" className="btn-secondary-inline" onClick={toggleAllRepeatableTasks}>
                        {selectedRepeatableTaskIds.length === repeatableTasks.length ? 'Clear All' : 'Select All'}
                      </button>
                    )}
                  </div>

                  {!selectedEmployeeId ? (
                    <div className="no-tasks compact">Select employee first.</div>
                  ) : loadingRepeatables ? (
                    <div className="no-tasks compact">Loading repeated tasks...</div>
                  ) : repeatableTasks.length === 0 ? (
                    <div className="no-tasks compact">No repeated tasks added for this employee yet.</div>
                  ) : (
                    <>
                      {editingRepeatedTaskId && (
                        <div className="repeat-task-edit-panel">
                          <div className="repeat-task-edit-panel-header">
                            <h4>Edit Repeated Task</h4>
                            <button
                              type="button"
                              className="repeat-task-icon-button"
                              onClick={cancelRepeatedTaskEdit}
                              disabled={savingRepeatedEdit}
                              title="Cancel edit"
                              aria-label="Cancel repeated task edit"
                            >
                              <X size={16} />
                            </button>
                          </div>

                          <div className="form-group">
                            <label htmlFor="editRepeatedTaskName">Repeated Task Title *</label>
                            <input
                              id="editRepeatedTaskName"
                              name="name"
                              type="text"
                              value={editRepeatedForm.name}
                              onChange={handleEditRepeatedInputChange}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  updateEmployeeRepeatedTask();
                                }
                              }}
                              required
                            />
                          </div>

                          <div className="form-group">
                            <label htmlFor="editRepeatedTaskDescription">Description</label>
                            <textarea
                              id="editRepeatedTaskDescription"
                              name="description"
                              value={editRepeatedForm.description}
                              onChange={handleEditRepeatedInputChange}
                              rows={3}
                            />
                          </div>

                          <div className="repeat-task-edit-actions">
                            <button
                              type="button"
                              className="btn-secondary-inline"
                              onClick={cancelRepeatedTaskEdit}
                              disabled={savingRepeatedEdit}
                            >
                              <X size={16} />
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="btn-secondary-inline primary"
                              onClick={updateEmployeeRepeatedTask}
                              disabled={savingRepeatedEdit}
                            >
                              <Save size={16} />
                              {savingRepeatedEdit ? 'Saving...' : 'Save Changes'}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="repeat-task-list">
                        {repeatableTasks.map((task) => (
                          <div
                            key={task.id}
                            className={`repeat-task-item ${Number(editingRepeatedTaskId) === Number(task.id) ? 'is-editing' : ''}`}
                          >
                            <button
                              type="button"
                              className={`repeat-task-select-button ${selectedRepeatableTaskIds.includes(task.id) ? 'is-selected' : ''}`}
                              onClick={() => toggleRepeatableTask(task.id)}
                              role="checkbox"
                              aria-checked={selectedRepeatableTaskIds.includes(task.id)}
                              aria-label={`Select ${task.name}`}
                            />
                            <button
                              type="button"
                              className="repeat-task-copy"
                              onClick={() => toggleRepeatableTask(task.id)}
                            >
                              <strong>{task.name}</strong>
                              {task.description && <small>{task.description}</small>}
                            </button>
                            <button
                              type="button"
                              className="repeat-task-edit-button"
                              onClick={() => startRepeatedTaskEdit(task)}
                              title={`Edit ${task.name}`}
                              aria-label={`Edit ${task.name}`}
                            >
                              <Pencil size={15} />
                              Edit
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="scheduledDate">Schedule Task Date *</label>
                  <input
                    type="date"
                    id="scheduledDate"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            {taskCreationType === 'oneTime' && (
              <>
                <div className="form-group">
                  <label htmlFor="title">Task Title *</label>
                  <input
                    type="text"
                    id="title"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="Enter task title"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="description">Description *</label>
                  <textarea
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Enter task description"
                    rows={4}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="oneTimeScheduledDate">Schedule Task Date *</label>
                  <input
                    type="date"
                    id="oneTimeScheduledDate"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            <motion.button
              type="submit"
              className="btn-submit"
              disabled={submitting || employees.length === 0}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              {submitting
                ? 'Saving...'
                : taskCreationType === 'addRepeated'
                  ? 'Add Repeated Task'
                  : taskCreationType === 'repeat'
                    ? selectedRepeatableTaskIds.length > 0
                      ? `Assign ${selectedRepeatableTaskIds.length} Repeated Task${selectedRepeatableTaskIds.length > 1 ? 's' : ''}`
                      : 'Assign Repeated Task'
                    : 'Assign One Time Task'}
            </motion.button>
          </form>
        </motion.div>

        <motion.div
          className="team-tasks-section"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2>{isScopedTeamLead ? "Today's Team Tasks" : "Today's Selected Team Tasks"}</h2>
          {(isAdmin || isBranchManager) && !selectedTeamId ? (
            <div className="no-tasks">
              <p>Select a team to view today's assigned tasks</p>
            </div>
          ) : tasks.length === 0 ? (
            <div className="no-tasks">
              <p>No tasks assigned for today{selectedTeam ? ` in ${selectedTeam.name}` : ''}</p>
            </div>
          ) : (
            <div className="tasks-table-wrapper">
              <table className="tasks-table">
                <thead>
                  <tr>
                    <th>Task Title</th>
                    <th>Description</th>
                    <th>Assigned To</th>
                    <th>Status</th>
                    <th>Created Date</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => (
                    <motion.tr key={task.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
                      <td>{task.title || task.task_number}</td>
                      <td className="description-cell">{task.description}</td>
                      <td>{task.assigned_employee_name || 'N/A'}</td>
                      <td>
                        <span className={`status-badge ${task.state.toLowerCase().replace(' ', '-')}`}>
                          {getStatusDisplay(task.state)}
                        </span>
                      </td>
                      <td>{formatDate(task.created_at)}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
};

export default AssignTask;
