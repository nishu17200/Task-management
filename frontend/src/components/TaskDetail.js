import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { taskService, userService, commentService } from '../services/api';
import { handlePermissionError, handleApiError, showSuccess } from '../utils/errorHandler';
import { formatDateTime } from '../utils/dateUtils';
import { useAuth } from '../context/AuthContext';
import { hasAdminAccess } from '../utils/roleHelper';
import SelectDropdown from './SelectDropdown';
import MaterialSelect from './MaterialSelect';
import TeamSelect from './TeamSelect';
import '../styles/task-detail.css';
import '../styles/comments.css';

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

const TaskDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [editing, setEditing] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showStateModal, setShowStateModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [teamUsers, setTeamUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [editData, setEditData] = useState({});
  const [assignData, setAssignData] = useState({ assigned_to: '', assignment_group: '' });
  const [stateData, setStateData] = useState({ state: '', resolution_notes: '' });

  // Comments state
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [submitLoading, setSubmitLoading] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState(null);

  // All possible states
  const allStateOptions = ['New', 'In Progress', 'On Hold', 'Resolved', 'Closed', 'Canceled'];

  // Employees can only transition to: New, In Progress, On Hold, Resolved
  // Admins can transition to any state
  // Task creator can close/reopen resolved tasks
  const employeeAllowedStates = ['New', 'In Progress', 'On Hold', 'Resolved'];
  const isAdmin = hasAdminAccess(user);
  const isCreator = task && Number(user?.id) === Number(task?.created_by_id);
  const isAssigned = task && Number(user?.id) === Number(task?.assigned_to_id);

  // Determine available state options
  let stateOptions = isAdmin ? allStateOptions : employeeAllowedStates;

  // If creator and task is RESOLVED, allow Close and Reopen options
  if (task && task.state === 'Resolved' && isCreator && !isAdmin) {
    stateOptions = ['Closed', 'Reopened'];
  }

  // Fetch task
  useEffect(() => {
    const fetchTask = async () => {
      try {
        setLoading(true);
        setError(null);
        console.log('Fetching task:', id);
        const response = await taskService.getTaskById(id);
        console.log('Task API response:', response.data);
        setTask(response.data);
        setEditData(response.data);
        setAssignData({
          assigned_to: response.data.assigned_to || '',
          assignment_group: response.data.assignment_group,
        });
        setStateData({
          state: response.data.state || 'New',
          resolution_notes: response.data.resolution_notes || '',
        });
      } catch (err) {
        const errorMsg = `Failed to fetch task details: ${err.response?.data?.detail || err.message || 'Unknown error'}`;
        setError(errorMsg);
        console.error('TaskDetail error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchTask();
  }, [id]);

  // Fetch comments when task is loaded
  useEffect(() => {
    if (task?.id) {
      fetchComments();
    }
  }, [task?.id]);

  // Fetch comments from API
  const fetchComments = async () => {
    try {
      setCommentsLoading(true);
      const response = await commentService.getComments(id);
      setComments(response.data.comments || []);
    } catch (err) {
      console.error('Failed to fetch comments:', err);
      setComments([]);
    } finally {
      setCommentsLoading(false);
    }
  };

  // Handle add comment
  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) {
      handleApiError({}, 'Comment text is required');
      return;
    }

    try {
      setSubmitLoading(true);
      const response = await commentService.addComment(id, { comment_text: commentText });
      setComments([...comments, response.data]);
      setCommentText('');
      showSuccess('Comment added successfully');
    } catch (err) {
      console.error('Error adding comment:', err);
      handleApiError(err, 'Failed to add comment');
    } finally {
      setSubmitLoading(false);
    }
  };

  // Handle edit comment
  const handleEditComment = async (commentId) => {
    if (!editingCommentText.trim()) {
      handleApiError({}, 'Comment text is required');
      return;
    }

    try {
      setSubmitLoading(true);
      const response = await commentService.updateComment(commentId, { comment_text: editingCommentText });
      setComments(comments.map(c => c.id === commentId ? response.data : c));
      setEditingCommentId(null);
      setEditingCommentText('');
      showSuccess('Comment updated successfully');
    } catch (err) {
      console.error('Error updating comment:', err);
      handleApiError(err, 'Failed to update comment');
    } finally {
      setSubmitLoading(false);
    }
  };

  // Handle delete comment
  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) {
      return;
    }

    try {
      setDeletingCommentId(commentId);
      await commentService.deleteComment(commentId);
      setComments(comments.filter(c => c.id !== commentId));
      showSuccess('Comment deleted successfully');
    } catch (err) {
      console.error('Error deleting comment:', err);
      handleApiError(err, 'Failed to delete comment');
    } finally {
      setDeletingCommentId(null);
    }
  };

  // Check if user can edit/delete comment
  const canEditComment = (comment) => {
    const commentOwner = Number(comment?.user_id);
    const currentUserId = Number(user?.id);
    return isAdmin || (commentOwner > 0 && currentUserId > 0 && commentOwner === currentUserId);
  };

  const canDeleteComment = (comment) => {
    const commentOwner = Number(comment?.user_id);
    const currentUserId = Number(user?.id);
    return isAdmin || (commentOwner > 0 && currentUserId > 0 && commentOwner === currentUserId);
  };

  // Fetch team users when assignment group is selected
  useEffect(() => {
    if (assignData.assignment_group) {
      const fetchTeamUsers = async () => {
        setLoadingUsers(true);
        try {
          const response = await userService.getUsersByTeam(assignData.assignment_group);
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
    }
  }, [assignData.assignment_group]);

  // Handle update
  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      setError(null);
      console.log('Updating task:', id);
      const updatePayload = {
        short_description: editData.short_description,
        description: editData.description,
        category: editData.category,
        subcategory: editData.subcategory,
        impact: editData.impact,
        urgency: editData.urgency,
        state: editData.state,
        assignment_group: editData.assignment_group,
        assigned_to: editData.assigned_to,
        resolution_notes: editData.resolution_notes,
      };

      // Validate Resolved state requires resolution_notes
      if (editData.state === 'Resolved' && !editData.resolution_notes) {
        setError('Resolution notes are mandatory when state is Resolved');
        setActionLoading(false);
        return;
      }

      const response = await taskService.updateTask(id, updatePayload);
      console.log('Update response:', response.data);
      setTask(response.data);
      setEditing(false);
      showSuccess('Task updated successfully!', 'Task Updated');
    } catch (err) {
      console.error('Update error:', err);
      if (err.response?.status === 403) {
        handlePermissionError(err);
      } else {
        handleApiError(err, 'Failed to update task');
      }
    } finally {
      setActionLoading(false);
    }
  };

  // Handle state change through modal
  const handleStateChange = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      setError(null);
      console.log('Changing state to:', stateData.state);

      const updatePayload = {
        state: stateData.state,
        resolution_notes: stateData.resolution_notes || undefined,
      };

      // Validate Resolved state requires resolution_notes
      if (stateData.state === 'Resolved' && !stateData.resolution_notes) {
        setError('Resolution notes are mandatory when changing state to Resolved');
        setActionLoading(false);
        return;
      }

      const response = await taskService.updateTask(id, updatePayload);
      console.log('State change response:', response.data);
      setTask(response.data);
      setEditData(response.data);
      setStateData({
        state: response.data.state,
        resolution_notes: response.data.resolution_notes || '',
      });
      setShowStateModal(false);
      showSuccess('Task state updated successfully!', 'State Changed');
    } catch (err) {
      console.error('State change error:', err);
      if (err.response?.status === 403) {
        handlePermissionError(err);
      } else {
        handleApiError(err, 'Failed to change state');
      }
    } finally {
      setActionLoading(false);
    }
  };

  // Handle assign
  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignData.assigned_to || !assignData.assignment_group) {
      alert('Please fill all assignment fields');
      return;
    }
    try {
      setActionLoading(true);
      console.log('Assigning task:', id);
      const response = await taskService.assignTask(id, assignData);
      setTask(response.data);
      setEditData(response.data);
      setShowAssignModal(false);
      setError(null);
      showSuccess('Task assigned successfully!', 'Assignment Complete');
    } catch (err) {
      console.error('Assign error:', err);
      if (err.response?.status === 403) {
        handlePermissionError(err);
      } else {
        handleApiError(err, 'Failed to assign task');
      }
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="loading"><div className="spinner"></div>Loading...</div>;
  }

  if (!task) {
    return <div className="alert alert-error">{error}</div>;
  }

  const getStateBadgeClass = (state) => {
    const classMap = {
      'New': 'badge-new',
      'In Progress': 'badge-in-progress',
      'On Hold': 'badge-on-hold',
      'Resolved': 'badge-resolved',
      'Closed': 'badge-closed',
      'Canceled': 'badge-closed',
    };
    return classMap[state] || 'badge-new';
  };

  const getPriorityBadgeClass = (priority) => {
    return `badge-${priority.toLowerCase()}`;
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">{task.task_number} - {task.short_description}</h2>
        <button className="btn btn-secondary" onClick={() => navigate('/tasks')}>← Back</button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Status Info */}
      <div style={{ marginBottom: '20px', display: 'flex', gap: '20px', alignItems: 'center' }}>
        <div>
          <strong>State:</strong> <span className={`badge ${getStateBadgeClass(task.state)}`}>{task.state}</span>
        </div>
        <div>
          <strong>Priority:</strong> <span className={`badge ${getPriorityBadgeClass(task.priority)}`}>{task.priority}</span>
        </div>
        <div>
          <strong>Impact:</strong> <span className={`badge badge-${task.impact.toLowerCase()}`}>{task.impact}</span>
        </div>
        <div>
          <strong>Urgency:</strong> <span className={`badge badge-${task.urgency.toLowerCase()}`}>{task.urgency}</span>
        </div>
      </div>

      {/* Task Details */}
      {!editing ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
            <div>
              <strong>Caller:</strong> <p>{task.caller}</p>
            </div>
            <div>
              <strong>Category:</strong> <p>{task.category} / {task.subcategory}</p>
            </div>
            <div>
              <strong>Assignment Group:</strong> <p>{task.assignment_group}</p>
            </div>
            <div>
              <strong>Assigned To:</strong> <p>{task.assigned_to || '-'}</p>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <strong>Description:</strong> <p>{task.description}</p>
            </div>
            {task.resolution_notes && (
              <div style={{ gridColumn: '1 / -1' }}>
                <strong>Resolution Notes:</strong> <p>{task.resolution_notes}</p>
              </div>
            )}
            {task.completion_remark && (
              <div style={{ gridColumn: '1 / -1' }}>
                <strong>Employee Completion Remark:</strong> <p>{task.completion_remark}</p>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '20px', marginBottom: '20px', fontSize: '12px', color: '#6b7280' }}>
            <div>
              <strong>Created:</strong> <p>{formatDateTime(task.created_at)}</p>
            </div>
            <div>
              <strong>Updated:</strong> <p>{formatDateTime(task.updated_at)}</p>
            </div>
            {task.resolved_at && (
              <div>
                <strong>Resolved:</strong> <p>{formatDateTime(task.resolved_at)}</p>
              </div>
            )}
            {task.closed_at && (
              <div>
                <strong>Closed:</strong> <p>{formatDateTime(task.closed_at)}</p>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="button-group">
            {task.state !== 'Closed' && (
              <>
                <button className="btn btn-primary" onClick={() => setEditing(true)}>✎ Edit Details</button>
                <button className="btn btn-info" onClick={() => setShowStateModal(true)}>🔄 Change State</button>
                {task.state !== 'In Progress' && !task.assigned_to && (
                  <button className="btn btn-warning" onClick={() => setShowAssignModal(true)}>👤 Assign</button>
                )}
              </>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={handleUpdate}>
          <div className="form-row">
            <div className="form-group">
              <label>Caller</label>
              <input type="text" value={editData.caller} disabled />
            </div>
            <div className="form-group">
              <label>State</label>
              <SelectDropdown
                value={editData.state}
                onChange={(e) => setEditData({ ...editData, state: e.target.value })}
                options={stateOptions}
                placeholder="Select state"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Impact</label>
              <MaterialSelect
                value={editData.impact}
                onChange={(e) => setEditData({ ...editData, impact: e.target.value })}
                options={['High', 'Medium', 'Low']}
                placeholder="Select impact"
              />
            </div>
            <div className="form-group">
              <label>Urgency</label>
              <MaterialSelect
                value={editData.urgency}
                onChange={(e) => setEditData({ ...editData, urgency: e.target.value })}
                options={['High', 'Medium', 'Low']}
                placeholder="Select urgency"
              />
            </div>
          </div>

          <div className="form-group">
            <label>Short Description</label>
            <input
              type="text"
              value={editData.short_description}
              onChange={(e) => setEditData({ ...editData, short_description: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label>Description</label>
            <textarea
              value={editData.description}
              onChange={(e) => setEditData({ ...editData, description: e.target.value })}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Category</label>
              <input
                type="text"
                value={editData.category}
                onChange={(e) => setEditData({ ...editData, category: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Subcategory</label>
              <input
                type="text"
                value={editData.subcategory}
                onChange={(e) => setEditData({ ...editData, subcategory: e.target.value })}
              />
            </div>
          </div>

          {editData.state === 'Resolved' && (
            <div className="form-group">
              <label>Resolution Notes <span style={{ color: 'red' }}>*</span></label>
              <textarea
                value={editData.resolution_notes || ''}
                onChange={(e) => setEditData({ ...editData, resolution_notes: e.target.value })}
                placeholder="Enter resolution notes (required for Resolved state)"
                required
              />
            </div>
          )}

          <div className="button-group">
            <button type="submit" className="btn btn-primary" disabled={actionLoading}>
              {actionLoading ? 'Saving...' : '✓ Save Changes'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Assign Modal */}
      <div className={`modal ${showAssignModal ? 'show' : ''}`} onClick={() => setShowAssignModal(false)}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2>Assign Task</h2>
          </div>
          <div className="modal-body">
            <div className="form-group">
              <label>Assignment Group <span style={{ color: 'red' }}>*</span></label>
              <TeamSelect
                value={assignData.assignment_group}
                onChange={(e) => {
                  setAssignData({ ...assignData, assignment_group: e.target.value, assigned_to: '' });
                }}
                disabled={actionLoading}
                required
              />
            </div>
            <div className="form-group">
              <label>Assigned To</label>
              {!assignData.assignment_group ? (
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
                  value={assignData.assigned_to}
                  onChange={(e) => setAssignData({ ...assignData, assigned_to: e.target.value })}
                  options={loadingUsers ? ['Loading users...'] : (teamUsers.length > 0 ? teamUsers.map((user) => `${user.full_name} (${user.email})`) : ['No users available'])}
                  placeholder="Select an assignee (optional)"
                  disabled={actionLoading || loadingUsers || teamUsers.length === 0}
                />
              )}
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-primary" onClick={handleAssign} disabled={actionLoading || !assignData.assignment_group}>
              {actionLoading ? 'Assigning...' : '✓ Assign'}
            </button>
            <button className="btn btn-secondary" onClick={() => setShowAssignModal(false)}>Cancel</button>
          </div>
        </div>
      </div>

      {/* State Change Modal */}
      <div className={`modal ${showStateModal ? 'show' : ''}`} onClick={() => setShowStateModal(false)}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2>Change Task State</h2>
          </div>
          <div className="modal-body">
            <div className="form-group">
              <label>New State</label>
              <SelectDropdown
                value={stateData.state}
                onChange={(e) => setStateData({ ...stateData, state: e.target.value })}
                options={stateOptions}
                placeholder="Select new state"
              />
            </div>

            {stateData.state === 'Resolved' && (
              <div className="form-group">
                <label>Resolution Notes <span style={{ color: 'red' }}>*</span></label>
                <textarea
                  value={stateData.resolution_notes}
                  onChange={(e) => setStateData({ ...stateData, resolution_notes: e.target.value })}
                  placeholder="Enter resolution notes (mandatory for Resolved state)"
                  required
                />
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button className="btn btn-success" onClick={handleStateChange} disabled={actionLoading}>
              {actionLoading ? 'Updating...' : '✓ Update State'}
            </button>
            <button className="btn btn-secondary" onClick={() => setShowStateModal(false)}>Cancel</button>
          </div>
        </div>
      </div>

      {/* Comments Section */}
      <div className="comments-section">
        <h3 className="comments-title">💬 Comments / Discussion</h3>

        {/* Add Comment Form */}
        <form onSubmit={handleAddComment} className="comment-form">
          <textarea
            className="comment-textarea"
            placeholder="Add a comment..."
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            disabled={submitLoading}
            rows="3"
          />
          <div className="comment-form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitLoading || !commentText.trim()}
            >
              {submitLoading ? 'Posting...' : '✓ Add Comment'}
            </button>
          </div>
        </form>

        {/* Comments List */}
        {commentsLoading ? (
          <div className="loading"><div className="spinner"></div>Loading comments...</div>
        ) : comments.length === 0 ? (
          <div className="no-comments">No comments yet. Be the first to comment!</div>
        ) : (
          <div className="comments-list">
            {comments.map((comment) => (
              <div key={comment.id} className="comment-item">
                <div className="comment-header">
                  <div className="comment-author">
                    <span className="author-name">{comment.user_name}</span>
                    <span className="author-role">{comment.user_role}</span>
                  </div>
                  <span className="comment-date">{formatDateTime(comment.created_at)}</span>
                </div>

                {editingCommentId === comment.id ? (
                  <div className="comment-edit-form">
                    <textarea
                      className="comment-textarea"
                      value={editingCommentText}
                      onChange={(e) => setEditingCommentText(e.target.value)}
                      rows="2"
                    />
                    <div className="comment-actions">
                      <button
                        className="btn btn-primary"
                        onClick={() => handleEditComment(comment.id)}
                        disabled={submitLoading}
                      >
                        {submitLoading ? 'Saving...' : '✓ Save'}
                      </button>
                      <button
                        className="btn btn-secondary"
                        onClick={() => setEditingCommentId(null)}
                        disabled={submitLoading}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="comment-text">
                      {comment.comment_text}
                    </div>
                    {comment.updated_at && (
                      <div className="comment-edited">(edited {formatDateTime(comment.updated_at)})</div>
                    )}
                    <div className="comment-actions">
                      {canEditComment(comment) && (
                        <button
                          className="comment-action-btn"
                          onClick={() => {
                            setEditingCommentId(comment.id);
                            setEditingCommentText(comment.comment_text);
                          }}
                          disabled={submitLoading}
                        >
                          ✎ Edit
                        </button>
                      )}
                      {canDeleteComment(comment) && (
                        <button
                          className="comment-action-btn delete"
                          onClick={() => handleDeleteComment(comment.id)}
                          disabled={deletingCommentId === comment.id}
                        >
                          {deletingCommentId === comment.id ? '🗑️ Deleting...' : '🗑️ Delete'}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default TaskDetail;
