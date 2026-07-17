import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { normalizeRole } from '../utils/roleHelper';
import { formatDate } from '../utils/dateUtils';
import '../styles/assign-task.css';

const AssignTask = () => {
  const { user, token } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [repeatableTasks, setRepeatableTasks] = useState([]);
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

  const [userInfo, setUserInfo] = useState({
    branch_name: 'N/A',
    team_name: 'N/A',
  });

  const selectedEmployee = useMemo(
    () => employees.find((employee) => Number(employee.id) === Number(selectedEmployeeId)),
    [employees, selectedEmployeeId]
  );

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (selectedEmployeeId) {
      fetchEmployeeRepeatableTasks(selectedEmployeeId);
      setAddRepeatedForm((prev) => ({
        ...prev,
        assigned_to_id: prev.assigned_to_id || selectedEmployeeId,
      }));
    } else {
      setRepeatableTasks([]);
    }
    setSelectedRepeatableTaskIds([]);
  }, [selectedEmployeeId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      await Promise.all([
        fetchEmployees(),
        fetchTeamTasks(),
        fetchUserInfo(),
      ]);
    } catch (err) {
      setError('Failed to load page data');
      console.error('Error loading data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/tasks/team-employees', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('Only Team Leads can assign tasks');
        }
        throw new Error('Failed to fetch employees');
      }

      const data = await response.json();
      const employeeList = Array.isArray(data) ? data : [];
      setEmployees(employeeList);

      if (employeeList.length > 0) {
        setSelectedEmployeeId(String(employeeList[0].id));
        setAddRepeatedForm((prev) => ({
          ...prev,
          assigned_to_id: String(employeeList[0].id),
        }));
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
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

  const fetchTeamTasks = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/tasks/team', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('Only Team Leads can view team tasks');
        }
        throw new Error('Failed to fetch team tasks');
      }

      const data = await response.json();
      setTasks(data || []);
    } catch (err) {
      console.error('Error fetching team tasks:', err);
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
          branch_name: data.branch_name || 'N/A',
          team_name: data.team_name || 'N/A',
        });
      }
    } catch (err) {
      console.error('Error fetching user info:', err);
    }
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
      await fetchTeamTasks();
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

  const normalizedRole = normalizeRole(user?.role);
  if (normalizedRole !== 'TEAM_LEAD') {
    return (
      <motion.div className="assign-task-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="access-denied">
          <h2>Access Denied</h2>
          <p>Only Team Leads can assign tasks.</p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="assign-task-container"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <div className="assign-task-header">
        <h1>Assign Task</h1>
        <p>Assign repeated or one-time tasks to your team members</p>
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
                <input id="branch" type="text" value={userInfo.branch_name} readOnly className="read-only" />
              </div>

              <div className="form-group">
                <label htmlFor="team">Team</label>
                <input id="team" type="text" value={userInfo.team_name} readOnly className="read-only" />
              </div>
            </div>

            <div className="form-group employee-first-field">
              <label htmlFor="selectedEmployee">Employee *</label>
              <select
                id="selectedEmployee"
                value={selectedEmployeeId}
                onChange={handleEmployeeChange}
                disabled={employees.length === 0}
                required={taskCreationType !== 'addRepeated'}
              >
                <option value="">Select employee first</option>
                {employees.length === 0 ? (
                  <option disabled>No employees in your team</option>
                ) : (
                  employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.full_name} ({employee.email})
                    </option>
                  ))
                )}
              </select>
              <small>Repeated tasks below are loaded according to this employee.</small>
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
                  <label htmlFor="addRepeatedEmployee">Employee *</label>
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
                        {employee.full_name} ({employee.email})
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
                    <div className="repeat-task-list">
                      {repeatableTasks.map((task) => (
                        <label key={task.id} className="repeat-task-item">
                          <input
                            type="checkbox"
                            checked={selectedRepeatableTaskIds.includes(task.id)}
                            onChange={() => toggleRepeatableTask(task.id)}
                          />
                          <span>
                            <strong>{task.name}</strong>
                            {task.description && <small>{task.description}</small>}
                          </span>
                        </label>
                      ))}
                    </div>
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
          <h2>Today's Team Tasks</h2>
          {tasks.length === 0 ? (
            <div className="no-tasks">
              <p>No team tasks assigned for today</p>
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
