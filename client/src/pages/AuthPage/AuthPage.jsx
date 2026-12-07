import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiEye, FiEyeOff, FiX } from 'react-icons/fi';
import { FaApple, FaFacebook } from 'react-icons/fa';
import { FcGoogle } from 'react-icons/fc';
import api from '../../services/api';
import { useStore } from '../../context/StoreContext';
import authModelImg from '../../assets/auth-model.png';
import './AuthPage.css';

const AuthPage = () => {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [verifyModalEmail, setVerifyModalEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const store = useStore();
  const navigate = useNavigate();

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setShowPassword(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        if (typeof store?.login === 'function') {
          await store.login({ email, password });
        } else {
          const res = await api.post('/auth/login', { email, password });
          const token = res.data?.token || res.data?.data?.token;
          if (token) localStorage.setItem('token', token);
        }
        sessionStorage.setItem('modimal_show_welcome', 'true');
        navigate('/');
      } else {
        const payload = {
          name: `${firstName} ${lastName}`.trim(),
          email,
          password,
        };

        if (typeof store?.register === 'function') {
          await store.register(payload);
        } else if (typeof store?.signup === 'function') {
          await store.signup(payload);
        } else {
          await api.post('/auth/register', payload);
        }

        setVerifyModalEmail(email);
      }
    } catch (err) {
      const serverMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.response?.data?.errors?.[0]?.message ||
        err.message;
      setError(serverMsg || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseVerifyModal = () => {
    setVerifyModalEmail('');
    setPassword('');
    setMode('login');
  };

  return (
    <div className="auth-page">
      <div className="auth-split-container">
        {/* Sol Statik Şəkil */}
        <div className="auth-image-side">
          <img src={authModelImg} alt="Modimal Collection" />
        </div>

        {/* Sağ Form Sütunu */}
        <div className="auth-form-side">
          <div className="auth-form-box">
            <h1>{mode === 'login' ? 'Log In' : 'Create Account'}</h1>

            {error && <div className="auth-error-banner">{error}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              {mode === 'register' && (
                <>
                  <input
                    type="text"
                    placeholder="First Name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                  <input
                    type="text"
                    placeholder="Last Name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </>
              )}

              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <div className="auth-password-field">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  className="password-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <FiEye /> : <FiEyeOff />}
                </button>
              </div>

              {mode === 'login' && (
                <div className="auth-forgot-row">
                  <button
                    type="button"
                    className="auth-link-muted"
                    onClick={() =>
                      setError('Password reset instructions have been sent if the account exists.')
                    }
                  >
                    Forgot Your Password?
                  </button>
                </div>
              )}

              <button type="submit" className="auth-submit-btn" disabled={submitting}>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Log In'
                    : 'Register Now'}
              </button>
            </form>

            <p className="auth-switch-text">
              {mode === 'login' ? (
                <>
                  New To Modimal?{' '}
                  <button type="button" onClick={() => switchMode('register')}>
                    Create An Account
                  </button>
                </>
              ) : (
                <>
                  Already Have An Account?{' '}
                  <button type="button" onClick={() => switchMode('login')}>
                    Log In
                  </button>
                </>
              )}
            </p>

            <div className="auth-or-label">Or</div>

            <div className="auth-social-row">
              <button type="button" className="social-circle-btn apple" aria-label="Continue with Apple">
                <FaApple />
              </button>
              <button type="button" className="social-circle-btn google" aria-label="Continue with Google">
                <FcGoogle />
              </button>
              <button type="button" className="social-circle-btn facebook" aria-label="Continue with Facebook">
                <FaFacebook />
              </button>
            </div>

            {mode === 'register' && (
              <p className="auth-terms-text">
                By Clicking Register Now&apos; you Agree To{' '}
                <Link to="/sustainability">Terms&amp; Conditions</Link> And{' '}
                <Link to="/sustainability">Privacy Policy</Link>.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Verify Your Email Address Modal */}
      {verifyModalEmail && (
        <div className="auth-modal-backdrop" onClick={handleCloseVerifyModal}>
          <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="auth-modal-close"
              onClick={handleCloseVerifyModal}
              aria-label="Close"
            >
              <FiX />
            </button>

            <h2>Verify Your Email Address</h2>

            <p className="auth-modal-desc">
              We&apos;ve Sent An Email To <strong>{verifyModalEmail}</strong> To Verify Your Email
              Address And Activate Your Account. The Link In The Email Will Expire In 24 Hours.
            </p>

            <p className="auth-modal-subdesc">
              <button type="button" onClick={handleCloseVerifyModal}>
                Click Here
              </button>{' '}
              If You Did Not Receive An Email Or Would Like To Change The Email Address You
              Registered With
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuthPage;