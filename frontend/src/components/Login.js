import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getDashboardPath } from '../utils/roleHelper';
import '../styles/auth-complete-theme.css';

const previewTasks = [
  { title: 'Current Day Tasks', meta: '12 active', status: 'Live', tone: 'blue' },
  { title: 'Attendance Review', meta: '4 pending', status: 'Review', tone: 'teal' },
  { title: 'Approvals Queue', meta: '8 requests', status: 'Fast', tone: 'purple' },
];

const activityItems = [
  { label: 'Branch sync', value: 'Delhi', icon: ClipboardCheck },
  { label: 'Team flow', value: 'Inventory', icon: Users },
  { label: 'Task health', value: 'Stable', icon: Activity },
];

const runawayOffsets = [
  { x: -38, y: -14 },
  { x: 42, y: 18 },
  { x: -28, y: 34 },
  { x: 50, y: -24 },
  { x: 0, y: 40 },
  { x: -24, y: -30 },
];

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const buildJaggedPath = (start, end, seed, segments = 8) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const normalX = -dy / length;
  const normalY = dx / length;
  const points = [];

  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    const taper = Math.sin(Math.PI * t);
    const wobble =
      index === 0 || index === segments
        ? 0
        : (Math.sin((seed + 1.7) * t * 8.9) * 22 + Math.cos((seed + 3.2) * t * 5.6) * 13) * taper;

    points.push({
      x: start.x + dx * t + normalX * wobble,
      y: start.y + dy * t + normalY * wobble,
    });
  }

  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
};

const createCrackScene = (point) => {
  const width = window.innerWidth || 1440;
  const height = window.innerHeight || 900;
  const x = clamp(point?.x ?? width / 2, 0, width);
  const y = clamp(point?.y ?? height / 2, 0, height);
  const start = { x, y };

  const endpoints = [
    { x: -60, y: clamp(y - height * 0.36, -80, height + 80) },
    { x: clamp(x - width * 0.22, -80, width + 80), y: -70 },
    { x: width + 70, y: clamp(y - height * 0.32, -80, height + 80) },
    { x: width + 70, y: clamp(y + height * 0.26, -80, height + 80) },
    { x: clamp(x + width * 0.2, -80, width + 80), y: height + 70 },
    { x: clamp(x - width * 0.34, -80, width + 80), y: height + 70 },
    { x: -70, y: clamp(y + height * 0.28, -80, height + 80) },
    { x: width * 0.52, y: -70 },
    { x: width * 0.86, y: height + 70 },
  ];

  const paths = endpoints.map((end, index) => ({
    d: buildJaggedPath(start, end, index + 1, index % 3 === 0 ? 9 : 8),
    delay: index * 0.035,
    width: index % 3 === 0 ? 2.8 : 2.1,
    kind: 'primary',
  }));

  endpoints.forEach((end, index) => {
    const dx = end.x - x;
    const dy = end.y - y;
    const branchT = 0.34 + (index % 4) * 0.11;
    const base = {
      x: x + dx * branchT,
      y: y + dy * branchT,
    };
    const angle = Math.atan2(dy, dx) + (index % 2 === 0 ? 1 : -1) * (0.72 + (index % 3) * 0.18);
    const length = clamp(Math.min(width, height) * (0.16 + (index % 4) * 0.035), 120, 330);
    const endPoint = {
      x: clamp(base.x + Math.cos(angle) * length, -70, width + 70),
      y: clamp(base.y + Math.sin(angle) * length, -70, height + 70),
    };

    paths.push({
      d: buildJaggedPath(base, endPoint, index + 12, 4 + (index % 2)),
      delay: 0.12 + index * 0.025,
      width: 1.35,
      kind: 'branch',
    });
  });

  const shards = Array.from({ length: 18 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 18 + Math.sin(index * 1.4) * 0.18;
    const distance = 58 + (index % 6) * 26;
    return {
      x: clamp(x + Math.cos(angle) * distance, 12, width - 12),
      y: clamp(y + Math.sin(angle) * distance, 12, height - 12),
      size: 18 + (index % 5) * 8,
      rotate: Math.round((angle * 180) / Math.PI) + index * 7,
      delay: 0.16 + index * 0.018,
    };
  });

  return { x, y, width, height, paths, shards };
};

const ScreenCrackTransition = ({ scene }) => {
  if (!scene) return null;

  return (
    <motion.div
      className="screen-crack-overlay"
      style={{
        '--crack-x': `${scene.x}px`,
        '--crack-y': `${scene.y}px`,
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.12 }}
    >
      <div className="screen-crack-vignette" />
      <motion.div
        className="screen-crack-impact"
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: [0.2, 1.4, 2.4], opacity: [0, 1, 0] }}
        transition={{ duration: 0.65, ease: 'easeOut' }}
      />
      <svg
        className="screen-crack-svg"
        viewBox={`0 0 ${scene.width} ${scene.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <filter id="crackGlow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="0" stdDeviation="1.8" floodColor="#ffffff" floodOpacity="0.85" />
            <feDropShadow dx="1.2" dy="1.2" stdDeviation="1.2" floodColor="#020617" floodOpacity="0.45" />
          </filter>
        </defs>
        {scene.paths.map((path, index) => (
          <g key={`${path.kind}-${index}`}>
            <motion.path
              d={path.d}
              className="crack-shadow-line"
              strokeWidth={path.width + 2.8}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: [0, 0.62, 0.72] }}
              transition={{ duration: path.kind === 'primary' ? 0.82 : 0.55, delay: path.delay, ease: 'easeOut' }}
            />
            <motion.path
              d={path.d}
              className="crack-highlight-line"
              strokeWidth={path.width}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: [0, 1, 0.96] }}
              transition={{ duration: path.kind === 'primary' ? 0.78 : 0.5, delay: path.delay + 0.035, ease: 'easeOut' }}
            />
          </g>
        ))}
      </svg>

      {scene.shards.map((shard, index) => (
        <motion.span
          key={index}
          className="screen-crack-shard"
          style={{
            left: shard.x,
            top: shard.y,
            width: shard.size,
            height: shard.size * 0.72,
            rotate: `${shard.rotate}deg`,
          }}
          initial={{ opacity: 0, scale: 0.3, x: 0, y: 0 }}
          animate={{
            opacity: [0, 0.7, 0.25],
            scale: [0.3, 1, 1.08],
            x: Math.cos((shard.rotate * Math.PI) / 180) * 12,
            y: Math.sin((shard.rotate * Math.PI) / 180) * 12,
          }}
          transition={{ duration: 0.9, delay: shard.delay, ease: 'easeOut' }}
        />
      ))}

      <motion.div
        className="screen-crack-whiteout"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0, 0.72] }}
        transition={{ duration: 1.28, ease: 'easeInOut' }}
      />
    </motion.div>
  );
};

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [failedCredentialKey, setFailedCredentialKey] = useState('');
  const [runawayIndex, setRunawayIndex] = useState(0);
  const [buttonOffset, setButtonOffset] = useState({ x: 0, y: 0 });
  const [crackScene, setCrackScene] = useState(null);
  const submitButtonRef = useRef(null);
  const lastClickPointRef = useRef(null);
  const navigationTimerRef = useRef(null);
  const { login, isAuthenticated, user: authUser } = useAuth();
  const navigate = useNavigate();

  const trimmedEmail = email.trim();
  const credentialKey = `${trimmedEmail.toLowerCase()}::${password}`;
  const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const hasPassword = password.trim().length > 0;
  const isLoginReady = hasValidEmail && hasPassword;
  const isRejectedCredential = failedCredentialKey === credentialKey && failedCredentialKey !== '';
  const shouldButtonRun = !loading && (!isLoginReady || isRejectedCredential);

  useEffect(() => {
    if (!shouldButtonRun) {
      setButtonOffset({ x: 0, y: 0 });
      setRunawayIndex(0);
    }
  }, [shouldButtonRun]);

  useEffect(() => {
    return () => {
      if (navigationTimerRef.current) {
        clearTimeout(navigationTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated && authUser && !crackScene && !loading) {
      navigate(getDashboardPath(authUser), { replace: true });
    }
  }, [isAuthenticated, authUser, crackScene, loading, navigate]);

  const clearErrorOnEdit = () => {
    if (error) {
      setError('');
    }
  };

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    clearErrorOnEdit();
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    clearErrorOnEdit();
  };

  const getFallbackClickPoint = () => {
    const rect = submitButtonRef.current?.getBoundingClientRect();
    if (!rect) {
      return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    }

    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const captureClickPoint = (event) => {
    lastClickPointRef.current = {
      x: event.clientX,
      y: event.clientY,
    };
  };

  const dodgeSignInButton = (event) => {
    if (!shouldButtonRun) return;

    const nextIndex = (runawayIndex + 1) % runawayOffsets.length;
    setRunawayIndex(nextIndex);

    if (typeof event?.clientX === 'number' && submitButtonRef.current) {
      const rect = submitButtonRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = centerX - event.clientX;
      const dy = centerY - event.clientY;
      const distance = Math.hypot(dx, dy) || 1;
      const fallback = runawayOffsets[nextIndex];

      setButtonOffset({
        x: clamp((dx / distance) * 122 + fallback.x, -138, 138),
        y: clamp((dy / distance) * 44 + fallback.y, -58, 58),
      });
      return;
    }

    setButtonOffset(runawayOffsets[nextIndex]);
  };

  const startCrackTransition = (dashboardPath) => {
    const point = lastClickPointRef.current || getFallbackClickPoint();
    setCrackScene(createCrackScene(point));

    navigationTimerRef.current = setTimeout(() => {
      navigate(dashboardPath, { replace: true });
    }, 1320);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isLoginReady) {
      setError('Please enter a valid email address and password.');
      dodgeSignInButton();
      return;
    }

    if (isRejectedCredential) {
      setError('These login details were rejected. Please update them and try again.');
      dodgeSignInButton();
      return;
    }

    setLoading(true);
    let loginSucceeded = false;

    try {
      const response = await login(email, password);
      const dashboardPath = getDashboardPath(response.user);
      loginSucceeded = true;
      startCrackTransition(dashboardPath);
    } catch (err) {
      setFailedCredentialKey(credentialKey);
      setError(err.message);
    } finally {
      if (!loginSucceeded) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="auth-container login-page">
      <div className="login-background-grid" aria-hidden="true" />
      <ScreenCrackTransition scene={crackScene} />

      <motion.main
        className="login-shell"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: 'easeOut' }}
      >
        <motion.section
          className="login-showcase"
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.65, delay: 0.1, ease: 'easeOut' }}
        >
          <div className="login-brand-lockup">
            <img src="/nova-logo-official.svg" alt="NOVA" className="login-brand-logo" />
            <div>
              <span className="login-brand-name">NOVA</span>
              <span className="login-brand-subtitle">Task Management System</span>
            </div>
          </div>

          <div className="login-showcase-copy">
            <span className="login-kicker">Command workspace</span>
            <h1>NOVA keeps every task in motion.</h1>
            <p>Sign in to your workspace and pick up where your team left off.</p>
          </div>

          <div className="login-dashboard-preview" aria-hidden="true">
            <div className="preview-header">
              <div>
                <span className="preview-label">Today</span>
                <strong>Operations Board</strong>
              </div>
              <span className="preview-live-dot">Online</span>
            </div>

            <div className="preview-progress">
              <span />
            </div>

            <div className="preview-task-list">
              {previewTasks.map((task, index) => (
                <motion.div
                  key={task.title}
                  className={`preview-task-card preview-task-${task.tone}`}
                  animate={{ y: [0, index % 2 === 0 ? -8 : 8, 0] }}
                  transition={{
                    duration: 5 + index,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: index * 0.35,
                  }}
                >
                  <div className="preview-task-icon">
                    <CheckCircle2 size={18} />
                  </div>
                  <div>
                    <strong>{task.title}</strong>
                    <span>{task.meta}</span>
                  </div>
                  <em>{task.status}</em>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="login-activity-row" aria-hidden="true">
            {activityItems.map(({ label, value, icon: Icon }) => (
              <div className="login-activity-pill" key={label}>
                <Icon size={17} />
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section
          className="auth-card login-card"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.65, delay: 0.18, ease: 'easeOut' }}
        >
          <div className="login-card-top">
            <div className="login-card-logo-wrap">
              <img src="/nova-logo-official.svg" alt="NOVA Task Management System" className="auth-logo login-card-logo" />
            </div>
            <div className="login-secure-badge">
              <ShieldCheck size={16} />
              <span>Secure Access</span>
            </div>
          </div>

          <div className="login-heading">
            <h2 className="auth-title">Welcome Back</h2>
            <p className="auth-subtitle">Sign in to continue to NOVA</p>
          </div>

          {error && (
            <motion.div
              className="auth-error login-error"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="auth-form login-form">
            <div className="form-group login-field">
              <label htmlFor="email">Email Address</label>
              <div className="login-input-shell">
                <Mail size={19} />
                <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={handleEmailChange}
                  required
                  disabled={loading}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-group login-field">
              <label htmlFor="password">Password</label>
              <div className="login-input-shell">
                <Lock size={19} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  value={password}
                  onChange={handlePasswordChange}
                  required
                  disabled={loading}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() => setShowPassword(prev => !prev)}
                  disabled={loading}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <motion.button
              ref={submitButtonRef}
              type="submit"
              className={`auth-button login-submit ${shouldButtonRun ? 'login-submit-runaway' : ''}`}
              disabled={loading}
              animate={buttonOffset}
              transition={{ type: 'spring', stiffness: 520, damping: 26, mass: 0.62 }}
              onPointerDown={captureClickPoint}
              onPointerEnter={dodgeSignInButton}
              onPointerMove={dodgeSignInButton}
              onClick={(e) => {
                if (shouldButtonRun) {
                  e.preventDefault();
                  dodgeSignInButton(e);
                }
              }}
              whileHover={shouldButtonRun ? undefined : { y: -2 }}
              whileTap={shouldButtonRun ? undefined : { scale: 0.98 }}
            >
              {loading ? (
                <>
                  <span className="login-button-spinner" />
                  Signing in...
                </>
              ) : shouldButtonRun ? (
                <>
                  {isRejectedCredential ? 'Update Details' : 'Complete Details'}
                  <ArrowRight size={18} />
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight size={18} />
                </>
              )}
            </motion.button>
          </form>

          <div className="login-card-footer">
            <p className="auth-footer">
              New employee? <Link to="/register">Create an account</Link>
            </p>
          </div>
        </motion.section>
      </motion.main>
    </div>
  );
};

export default Login;
