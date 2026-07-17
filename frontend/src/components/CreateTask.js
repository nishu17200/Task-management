import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { taskService, userService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import TeamSelect from './TeamSelect';
import SelectDropdown from './SelectDropdown';
import '../styles/create-task.css';

const TEAM_OPTIONS = [
  'IT Team',
  'Account Team',
  'Social Media Team',
  'Inventory Team',
  'Marketing Team',
  'HR',
  'Order Processing Team',
  'Packaging Team',
  'Sales Team',
];

const CreateTask = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [teamUsers, setTeamUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [taskCreationType, setTaskCreationType] = useState('customized');
  const [repeatableTasks, setRepeatableTasks] = useState([]);
  const [selectedRepeatableTask, setSelectedRepeatableTask] = useState('');
  const [formData, setFormData] = useState({
    caller: user?.full_name || '',
    short_description: '',
    description: '',
    category: '',
    subcategory: '',
    impact: 'Medium',
    urgency: 'Medium',
    assignment_group: '',
    assigned_to: '',
    assigned_to_id: null,
  });
  const [selectedUser, setSelectedUser] = useState(null);

  // Auto-fill caller when user data loads
  useEffect(() => {
    if (user?.full_name && !formData.caller) {
      setFormData((prev) => ({ ...prev, caller: user.full_name }));
    }
  }, [user]);

  // Fetch repeatable tasks
  useEffect(() => {
    const fetchRepeatableTasks = async () => {
      try {
        const response = await fetch('http://localhost:8000/api/repeatable-tasks');
        if (response.ok) {
          const data = await response.json();
          setRepeatableTasks(data.filter(task => task.is_active));
        }
      } catch (err) {
        console.error('Failed to fetch repeatable tasks:', err);
      }
    };
    fetchRepeatableTasks();
  }, []);

  // Fetch users when assignment_group changes
  useEffect(() => {
    if (formData.assignment_group) {
      const fetchTeamUsers = async () => {
        setLoadingUsers(true);
        try {
          const response = await userService.getUsersByTeam(formData.assignment_group);
          setTeamUsers(response.data);
        } catch (err) {
          console.error('Failed to fetch team users:', err);
          setTeamUsers([]);
        } finally {
          setLoadingUsers(false);
        }
      };
      fetchTeamUsers();
    } else {
      setTeamUsers([]);
      setSelectedUser(null);
      setFormData({ ...formData, assigned_to: '', assigned_to_id: null });
    }
  }, [formData.assignment_group]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    // If assigning a user, find the user object and extract ID and name
    if (name === 'assigned_to' && value) {
      const selectedUserObj = teamUsers.find(
        (user) => `${user.full_name} (${user.email})` === value
      );

      if (selectedUserObj) {
        console.log(`[DEBUG] Selected user object:`, selectedUserObj);
        console.log(`[DEBUG] Assigned To ID: ${selectedUserObj.id}, Name: ${selectedUserObj.full_name}`);
        setSelectedUser(selectedUserObj);
        setFormData({
          ...formData,
          assigned_to: `${selectedUserObj.full_name} (${selectedUserObj.email})`,
          assigned_to_id: selectedUserObj.id,
        });
      } else {
        setSelectedUser(null);
        setFormData({ ...formData, [name]: value, assigned_to_id: null });
      }
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    let submitData;

    if (taskCreationType === 'repeat') {
      if (!selectedRepeatableTask) {
        setError('Please select a repeatable task');
        return;
      }
      if (!formData.assignment_group || !formData.assigned_to_id) {
        setError('Please select assignment group and assignee');
        return;
      }

      const repeatTask = repeatableTasks.find(t => t.id === parseInt(selectedRepeatableTask));
      if (!repeatTask) {
        setError('Selected task not found');
        return;
      }

      submitData = {
        caller: formData.caller,
        short_description: repeatTask.name,
        description: repeatTask.description || repeatTask.name,
        category: 'Repeatable',
        subcategory: 'System',
        impact: formData.impact,
        urgency: formData.urgency,
        assignment_group: formData.assignment_group,
        assigned_to: formData.assigned_to,
        assigned_to_id: formData.assigned_to_id,
      };
    } else {
      if (!formData.caller || !formData.short_description || !formData.description ||
          !formData.category || !formData.subcategory || !formData.assignment_group) {
        setError('Please fill all required fields');
        return;
      }
      if (!formData.assigned_to_id) {
        setError('Assigned To is required');
        return;
      }
      submitData = formData;
    }

    try {
      setLoading(true);
      setError(null);
      console.log('Creating task:', submitData);
      const response = await taskService.createTask(submitData);
      console.log('Create task response:', response.data);

      setSuccess(true);
      setSelectedUser(null);
      setTaskCreationType('customized');
      setSelectedRepeatableTask('');
      setFormData({
        caller: user?.full_name || '',
        short_description: '',
        description: '',
        category: '',
        subcategory: '',
        impact: 'Medium',
        urgency: 'Medium',
        assignment_group: '',
        assigned_to: '',
        assigned_to_id: null,
      });

      setTimeout(() => {
        navigate('/tasks');
      }, 1500);
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Failed to create task';
      setError(errorMsg);
      console.error('Create task error:', err);
    } finally {
      setLoading(false);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.3 } },
  };

  return (
    <motion.div
      className="card"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="card-header">
        <h2 className="card-title">✨ Create New Task</h2>
      </div>

      {error && (
        <motion.div
          className="alert alert-error"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          ❌ {error}
        </motion.div>
      )}
      {success && (
        <motion.div
          className="alert alert-success"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          ✓ Task created successfully! Redirecting...
        </motion.div>
      )}

      <motion.form onSubmit={handleSubmit} variants={containerVariants} className="create-task-form">
        {/* Task Creation Type */}
        <motion.div className="form-group" variants={itemVariants}>
          <label>Task Type <span style={{ color: '#ff1654' }}>*</span></label>
          <div style={{ display: 'flex', gap: '15px', marginTop: '10px', flexWrap: 'wrap' }}>
            <label className="task-type-option">
              <input
                type="radio"
                value="customized"
                checked={taskCreationType === 'customized'}
                onChange={(e) => setTaskCreationType(e.target.value)}
              />
              <span>Customized Task</span>
            </label>
            <label className="task-type-option">
              <input
                type="radio"
                value="repeat"
                checked={taskCreationType === 'repeat'}
                onChange={(e) => setTaskCreationType(e.target.value)}
              />
              <span>Repeat Task</span>
            </label>
          </div>
        </motion.div>

        {/* Caller */}
        <motion.div className="form-group" variants={itemVariants}>
          <label>Caller <span style={{ color: '#ff1654' }}>*</span></label>
          <motion.input
            type="text"
            name="caller"
            value={formData.caller}
            readOnly
            disabled
            placeholder="Your name"
            required
            whileFocus={{ scale: 1.02 }}
            style={{ opacity: 0.7, cursor: 'not-allowed' }}
          />
        </motion.div>

        {/* Repeat Task - Dropdown */}
        {taskCreationType === 'repeat' && (
          <motion.div className="form-group" variants={itemVariants}>
            <label>Select Repeatable Task <span style={{ color: '#ff1654' }}>*</span></label>
            <motion.select
              value={selectedRepeatableTask}
              onChange={(e) => setSelectedRepeatableTask(e.target.value)}
              disabled={loading || repeatableTasks.length === 0}
              whileFocus={{ scale: 1.02 }}
              required
            >
              <option value="">Select a predefined task</option>
              {repeatableTasks.map(task => (
                <option key={task.id} value={task.id}>
                  {task.name}
                </option>
              ))}
            </motion.select>
          </motion.div>
        )}

        {/* Customized Task - Input Fields */}
        {taskCreationType === 'customized' && (
          <>
            {/* Short Description */}
            <motion.div className="form-group" variants={itemVariants}>
              <label>Short Description <span style={{ color: '#ff1654' }}>*</span></label>
              <motion.input
                type="text"
                name="short_description"
                value={formData.short_description}
                onChange={handleInputChange}
                placeholder="Brief summary of the task"
                required
                whileFocus={{ scale: 1.02 }}
              />
            </motion.div>

            {/* Description */}
            <motion.div className="form-group" variants={itemVariants}>
              <label>Description <span style={{ color: '#ff1654' }}>*</span></label>
              <motion.textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                placeholder="Detailed description of the task"
                required
                whileFocus={{ scale: 1.02 }}
              />
            </motion.div>

            {/* Category and Subcategory */}
            <motion.div className="form-row" variants={itemVariants}>
              <div className="form-group">
                <label>Category <span style={{ color: '#ff1654' }}>*</span></label>
                <motion.input
                  type="text"
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                  placeholder="e.g., Software, Hardware, Network"
                  required
                  whileFocus={{ scale: 1.02 }}
                />
              </div>
              <div className="form-group">
                <label>Subcategory <span style={{ color: '#ff1654' }}>*</span></label>
                <motion.input
                  type="text"
                  name="subcategory"
                  value={formData.subcategory}
                  onChange={handleInputChange}
                  placeholder="e.g., Bug, Outage, Performance"
                  required
                  whileFocus={{ scale: 1.02 }}
                />
              </div>
            </motion.div>
          </>
        )}

        {/* Impact and Urgency */}
        <motion.div className="form-row" variants={itemVariants}>
          <div className="form-group">
            <label>Impact <span style={{ color: '#ff1654' }}>*</span></label>
            <SelectDropdown
              name="impact"
              value={formData.impact}
              onChange={handleInputChange}
              options={['High', 'Medium', 'Low']}
              placeholder="Select impact level"
            />
          </div>
          <div className="form-group">
            <label>Urgency <span style={{ color: '#ff1654' }}>*</span></label>
            <SelectDropdown
              name="urgency"
              value={formData.urgency}
              onChange={handleInputChange}
              options={['High', 'Medium', 'Low']}
              placeholder="Select urgency level"
            />
          </div>
        </motion.div>

        {/* Assignment Group and Assigned To */}
        <motion.div className="form-row" variants={itemVariants}>
          <div className="form-group">
            <label>Assignment Group <span style={{ color: '#ff1654' }}>*</span></label>
            <TeamSelect
              value={formData.assignment_group}
              onChange={(e) => {
                setFormData({ ...formData, assignment_group: e.target.value, assigned_to: '', assigned_to_id: null });
                setSelectedUser(null);
              }}
              disabled={loading}
              required
            />
          </div>
          <div className="form-group">
            <label>Assigned To <span style={{ color: '#ff1654' }}>*</span></label>
            {!formData.assignment_group ? (
              <SelectDropdown
                name="assigned_to"
                value=""
                onChange={() => {}}
                options={[]}
                placeholder="Select assignment group first"
                disabled={true}
              />
            ) : (
              <SelectDropdown
                name="assigned_to"
                value={formData.assigned_to}
                onChange={handleInputChange}
                options={loadingUsers ? ['Loading users...'] : (teamUsers.length > 0 ? teamUsers.map((user) => `${user.full_name} (${user.email})`) : ['No employees found in this team'])}
                placeholder={teamUsers.length === 0 ? "No employees found in this team" : "Select an assignee"}
                disabled={loading || loadingUsers || teamUsers.length === 0}
              />
            )}
          </div>
        </motion.div>

        {/* Buttons */}
        <motion.div className="button-group" variants={itemVariants}>
          <motion.button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            {loading ? '⏳ Creating...' : '✓ Create Task'}
          </motion.button>
          <motion.button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/tasks')}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Cancel
          </motion.button>
        </motion.div>
      </motion.form>
    </motion.div>
  );
};

export default CreateTask;
