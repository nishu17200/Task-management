import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import '../styles/auth-complete-theme.css';

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('verifying'); // verifying, success, error, pending
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const { verifyEmail, resendVerificationEmail } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const token = searchParams.get('token');
    const emailParam = searchParams.get('email');

    if (emailParam) {
      setEmail(emailParam);
    }

    if (token && emailParam) {
      verifyEmailToken(token, emailParam);
    } else if (emailParam) {
      setStatus('pending');
    } else {
      setStatus('error');
      setMessage('Invalid verification link');
    }
  }, [searchParams]);

  const verifyEmailToken = async (token, emailAddr) => {
    try {
      const response = await verifyEmail(token, emailAddr);
      setStatus('success');
      setMessage('Email verified successfully! Redirecting to login...');
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setStatus('error');
      setMessage(err.message);
    }
  };

  const handleResendEmail = async () => {
    if (!email) return;
    setResendLoading(true);
    try {
      await resendVerificationEmail(email);
      setStatus('pending');
      setMessage('Verification email sent! Check your inbox.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <motion.div
        className="auth-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <img src="/nova-logo-official.svg" alt="NOVA Logo" className="auth-logo" />
        <div>
          <h1 className="auth-title">NOVA</h1>
          <p className="auth-subtitle">Email Verification</p>

          {status === 'verifying' && (
            <div style={{ textAlign: 'center', padding: '30px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                border: '4px solid rgba(255, 107, 53, 0.2)',
                borderTop: '4px solid #ff6b35',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite'
              }} />
              <p style={{ margin: '0', color: '#a0aec0', fontSize: '13px' }}>Verifying your email...</p>
              <style>{`
                @keyframes spin {
                  to { transform: rotate(360deg); }
                }
              `}</style>
            </div>
          )}

          {status === 'success' && (
            <motion.div
              className="auth-success"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{ padding: '20px 0' }}
            >
              <div style={{ fontSize: '40px', marginBottom: '12px' }}>✅</div>
              <p style={{ fontSize: '16px', color: '#4ade80', marginBottom: '8px', margin: '0 0 8px 0' }}>
                Email Verified Successfully!
              </p>
              <p style={{ color: '#a0aec0', marginBottom: '20px', fontSize: '13px', margin: '0 0 20px 0' }}>
                You can now login to your account.
              </p>
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <Link to="/login" className="auth-button" style={{ textDecoration: 'none', display: 'block', textAlign: 'center' }}>
                  Go to Login
                </Link>
              </motion.div>
            </motion.div>
          )}

          {status === 'error' && (
            <motion.div
              className="auth-error-block"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              style={{ padding: '15px 0' }}
            >
              <div style={{ fontSize: '40px', marginBottom: '12px' }}>❌</div>
              <p style={{ fontSize: '15px', color: '#ff6b35', marginBottom: '8px', margin: '0 0 8px 0' }}>
                Verification Failed
              </p>
              <p style={{ color: '#a0aec0', marginBottom: '18px', fontSize: '13px', margin: '0 0 18px 0' }}>
                {message}
              </p>
              {email && (
                <>
                  <motion.button
                    className="auth-button"
                    onClick={handleResendEmail}
                    disabled={resendLoading}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    {resendLoading ? 'Sending...' : 'Resend Verification Email'}
                  </motion.button>
                  <p style={{ color: '#a0aec0', fontSize: '11px', marginTop: '12px', margin: '12px 0 0 0' }}>
                    Check spam folder if you don't see the email
                  </p>
                </>
              )}
            </motion.div>
          )}

          {status === 'pending' && (
            <div style={{ textAlign: 'center', padding: '15px 0' }}>
              <div style={{ fontSize: '40px', marginBottom: '12px' }}>📧</div>
              <p style={{ fontSize: '15px', color: '#ff6b35', marginBottom: '8px', margin: '0 0 8px 0' }}>
                Verification Email Sent
              </p>
              <p style={{ color: '#a0aec0', marginBottom: '15px', fontSize: '13px', lineHeight: '1.4', margin: '0 0 15px 0' }}>
                Please check your email at <strong>{email}</strong> and click the verification link.
              </p>
              {message && (
                <p style={{ color: '#4ade80', marginBottom: '18px', fontSize: '12px', margin: '0 0 18px 0' }}>
                  ✓ {message}
                </p>
              )}
              <motion.button
                className="auth-button"
                onClick={handleResendEmail}
                disabled={resendLoading}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                {resendLoading ? 'Sending...' : 'Resend Email'}
              </motion.button>
              <p style={{ color: '#a0aec0', fontSize: '11px', marginTop: '12px', margin: '12px 0 0 0' }}>
                Verification link expires in 24 hours
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default VerifyEmail;
