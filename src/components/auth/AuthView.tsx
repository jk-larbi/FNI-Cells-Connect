import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AuthService } from '../../services/authService';
import {
  Shield,
  Lock,
  User,
  Users,
  Building,
  ArrowRight,
  ArrowLeft,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  LogIn,
  UserPlus,
  Mail,
  Eye,
  EyeOff,
} from 'lucide-react';

export type AuthFlowView = 'tutor-signup' | 'login-select' | 'tutor-login' | 'admin-login';

interface AuthViewProps {
  initialView?: AuthFlowView;
  onBackToLanding?: () => void;
  onSuccess?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  initialView = 'login-select',
  onBackToLanding,
  onSuccess,
}) => {
  const { loginAdmin, loginTutor, registerTutor } = useAuth();
  const [currentView, setCurrentView] = useState<AuthFlowView>(initialView);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 80);
    return () => clearTimeout(timer);
  }, []);

  // Tutor Registration state (tutor enters full name, which automatically becomes username)
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [tutorRecoveryEmail, setTutorRecoveryEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  // Helper to sanitize full name: strictly removes .com, domains, @ emails, and special symbols
  const sanitizeFullName = (val: string) => {
    let cleaned = val;
    // Strip email address part if pasted
    if (cleaned.includes('@')) {
      cleaned = cleaned.split('@')[0];
    }
    // Remove web/domain extensions: .com, .org, .net, etc.
    cleaned = cleaned.replace(/\.(com|org|net|edu|gov|co|io|xyz|info|biz|me|online|live)\b/gi, '');
    // Replace dots with space and allow only letters, spaces, hyphens, and apostrophes
    cleaned = cleaned.replace(/\./g, ' ').replace(/[^a-zA-Z\s'-]/g, '');
    // Collapse multiple consecutive spaces
    return cleaned.replace(/\s+/g, ' ');
  };

  // Automatically derive clean @username from full name without any .com or domain artifacts
  const derivedUsername = useMemo(() => {
    let clean = regFullName.toLowerCase().trim();
    if (clean.includes('@')) clean = clean.split('@')[0];
    clean = clean.replace(/\.(com|org|net|edu|gov|co|io|xyz|info|biz|me|online|live)\b/gi, '');
    clean = clean.replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
    clean = clean.replace(/_(com|org|net|edu|gov|co|io)$/gi, '');
    return clean || '';
  }, [regFullName]);

  // Tutor Login state
  const [loginCellId, setLoginCellId] = useState('');
  const [loginTutorName, setLoginTutorName] = useState('');
  const [signupCellId, setSignupCellId] = useState('');
  const [signupCells, setSignupCells] = useState<Array<{ id: string; name: string }>>([]);
  const [loginTutors, setLoginTutors] = useState<Array<{ id: string; name: string }>>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [loginPassword, setLoginPassword] = useState('');
  const [showTutorPassword, setShowTutorPassword] = useState(false);

  // Administrator Login state (username or legacy email + password)
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  useEffect(() => {
    let active = true;
    AuthService.getTutorSignupCells().then(cells => {
      if (active) setSignupCells(cells);
    }).catch(error => {
      if (active) setErrorMessage(error?.message || 'Could not load the official cell list.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!loginCellId) { setLoginTutors([]); setLoginTutorName(''); return; }
    setDirectoryLoading(true);
    setLoginTutorName('');
    AuthService.getTutorsForCell(loginCellId).then(tutors => {
      if (active) setLoginTutors(tutors);
    }).catch(error => {
      if (active) setErrorMessage(error?.message || 'Could not load registered tutor names.');
    }).finally(() => { if (active) setDirectoryLoading(false); });
    return () => { active = false; };
  }, [loginCellId]);

  // Feedback states
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);

  // 1. Handle Tutor Registration (Strict Supabase Only - Enter Full Name -> Auto Username + Create & Confirm Password)
  const handleTutorSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessNotice('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setErrorMessage('Enter a valid Gmail or email address that you can access.');
      return;
    }

    if (!signupCellId) {
      setErrorMessage('Please select your cell fellowship.');
      return;
    }

    const cleanName = sanitizeFullName(regFullName).trim();
    if (!cleanName || cleanName.length < 2) {
      setErrorMessage('Please enter your full name (letters and spaces only, no .com or email).');
      return;
    }

    if (!regPassword || !regConfirmPassword) {
      setErrorMessage('Please create and confirm your personal password.');
      return;
    }

    if (regPassword.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setErrorMessage('Passwords do not match. Please verify your password confirmation.');
      return;
    }

    setIsLoading(true);
    try {
      const cleanUsername = derivedUsername || cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').replace(/_(com|org|net)$/gi, '');
      const res = await registerTutor({
        fullName: cleanName,
        email: regEmail.trim().toLowerCase(),
        username: cleanUsername,
        password: regPassword,
        confirmPassword: regConfirmPassword,
        cellId: signupCellId,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Registration failed.');
      } else {
        setSuccessNotice(res.verificationNotice || 'Account created! You are signed in immediately. Verify your email to activate password recovery.');
        if (onSuccess) onSuccess();
      }
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Handle Tutor Login (Direct Supabase Auth - Cell + Full Name / Username + Password)
  const handleTutorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessNotice('');

    if (!loginCellId || !loginTutorName.trim() || !loginPassword) {
      setErrorMessage('Please select your cell, enter your name or username, and enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginTutor({
        cellId: loginCellId,
        fullName: loginTutorName.trim(),
        password: loginPassword,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Authentication failed. Please verify credentials.');
      } else {
        if (onSuccess) onSuccess();
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Send a secure Supabase password-reset link to the registered email.
  const handlePasswordReset = async (email: string) => {
    setErrorMessage('');
    setSuccessNotice('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Enter your registered email address first.');
      return;
    }
    setIsSendingReset(true);
    try {
      const result = await AuthService.requestPasswordReset(cleanEmail);
      if (!result.success) setErrorMessage(result.error || 'Could not send the password reset link.');
      else setSuccessNotice('If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.');
    } finally {
      setIsSendingReset(false);
    }
  };

  // 3. Handle Admin Login (Strict Supabase Auth with Server-Side Admin Role Verification)
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessNotice('');

    if (!adminEmail.trim() || !adminPassword) {
      setErrorMessage('Please enter your administrator username and password.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginAdmin({
        username: adminEmail.trim(),
        password: adminPassword,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Administrator login failed.');
      } else {
        if (onSuccess) onSuccess();
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div data-auth-view={currentView} className="fni-auth-portal min-h-[100svh] min-h-screen bg-white text-[#182230] flex flex-col justify-start sm:justify-between items-center px-4 py-5 sm:py-12 relative overflow-x-hidden overflow-y-auto overscroll-y-contain font-sans selection:bg-[#C6A45A]/20 selection:text-[#142B4A]">
      {currentView === 'admin-login' && (
        <header className="fni-admin-signin-mobile-header">
          <span>FNI</span><span className="fni-admin-signin-mobile-divider" aria-hidden="true" /><span>CELLS CONNECT</span>
        </header>
      )}

      {/* Top Header / Back Navigation */}
      <div
        className={`w-full max-w-md mx-auto flex items-center justify-between z-10 mb-2 transition-all duration-700 ${
          isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
        }`}
      >
        {currentView === 'login-select' || currentView === 'tutor-signup' ? (
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] hover:text-[#142B4A] transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 text-[#C6A45A] group-hover:-translate-x-1 transition-transform" />
            <span>Back to Portal Home</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setErrorMessage('');
              setCurrentView('login-select');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] hover:text-[#142B4A] transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 text-[#C6A45A] group-hover:-translate-x-1 transition-transform" />
            <span>Back to Login Options</span>
          </button>
        )}
      </div>

      {/* Main Centered Container */}
      <main className="fni-auth-main w-full max-w-md mx-auto flex flex-col items-center text-center my-0 z-10">
        {/* Official FNI Ministry Logo with Floating Animation & Glow */}
        <div
          className={`fni-auth-logo relative mb-5 transition-all duration-700 transform ${
            isLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
          }`}
        >
          <div className="absolute -inset-2.5 rounded-3xl bg-gradient-to-r from-[#0F3E30]/25 via-[#C6A45A]/25 to-[#0F3E30]/25 dark:from-[#10B981]/30 dark:via-[#EEC068]/20 dark:to-[#10B981]/30 blur-md animate-pulse" />
          <div className="absolute -inset-1 rounded-2xl border border-[#0F3E30]/20 dark:border-[#10B981]/40" />
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-white dark:border-[#2E3F55] shadow-xl bg-[#0F3E30] dark:bg-[#101620] flex items-center justify-center p-0.5 relative z-10 hover:scale-105 transition-transform duration-300">
            <img
              src={`${import.meta.env.BASE_URL}fni-official-logo.jpg`}
              alt="Forerunners Network International Official Logo"
              className="w-full h-full object-cover rounded-xl"
            />
          </div>
        </div>

        {/* Global Error Banner */}
        {errorMessage && (
          <div className="w-full mb-4 p-3 bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs rounded-xl flex items-start gap-2.5 text-left animate-shake shadow-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="flex-1 font-medium">{errorMessage}</div>
          </div>
        )}

        {/* Global Success / Email Verification Banner */}
        {successNotice && (
          <div className="w-full mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs rounded-xl flex items-start gap-2.5 text-left animate-fade-in shadow-xs">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <div className="flex-1 font-medium">{successNotice}</div>
          </div>
        )}

        {/* Card Frame for Current Auth Mode */}
        <div className="fni-auth-card w-full bg-white/95 dark:bg-[#162030]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#2E3F55] shadow-2xl rounded-3xl p-6 sm:p-7 transition-all">
          {/* Top Segmented Mode Switcher (Log In vs Create Account) */}
          <div className="flex bg-[#F1F5F9] dark:bg-[#0D1726] p-1 rounded-2xl border border-[#E2E8F0] dark:border-[#2E3B4E] text-xs font-semibold mb-4">
            <button
              type="button"
              onClick={() => {
                setErrorMessage('');
                setSuccessNotice('');
                setCurrentView('tutor-signup');
              }}
              className={`flex-1 py-2.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                currentView === 'tutor-signup'
                  ? 'bg-[#0F3E30] text-white shadow-md dark:bg-[#10B981] dark:text-white font-bold'
                  : 'text-[#64748B] hover:text-[#0F3E30] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMessage('');
                setSuccessNotice('');
                setCurrentView('tutor-login');
              }}
              className={`flex-1 py-2.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                currentView === 'tutor-login' || currentView === 'login-select'
                  ? 'bg-[#0F3E30] text-white shadow-md dark:bg-[#10B981] dark:text-white font-bold'
                  : 'text-[#64748B] hover:text-[#0F3E30] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Log In</span>
            </button>
            {currentView === 'admin-login' && (
              <button
                type="button"
                className="py-2.5 px-3 rounded-xl bg-[#0F3E30] text-white shadow-md dark:bg-[#10B981] dark:text-white font-bold flex items-center justify-center gap-1.5"
              >
                <Shield className="w-3.5 h-3.5 text-[#C6A45A] dark:text-[#FDE68A]" />
                <span>Admin</span>
              </button>
            )}
          </div>

          {/* ============================================================ */}
          {/* 1. TUTOR REGISTRATION FORM (Strict Supabase Auth)            */}
          {/* ============================================================ */}
          {currentView === 'tutor-signup' && (
            <div className="space-y-4">
              <div className="border-b border-[#E2E8F0] dark:border-[#2E3F55] pb-3 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#064E3B]/80 border border-[#86EFAC] dark:border-[#059669]/60 text-[11px] font-bold text-[#166534] dark:text-[#6EE7B7] uppercase tracking-wider mb-2 shadow-xs">
                  <UserPlus className="w-3.5 h-3.5 text-[#166534] dark:text-[#6EE7B7]" />
                  <span>Tutor Registration</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
                  Register as a Tutor
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1 leading-relaxed">
                  Choose your registered cell, enter your full name, and create a password. Your username is generated automatically.
                </p>
              </div>

              <form onSubmit={handleTutorSignUp} className="space-y-3.5">
                {/* 1. Select Cell */}
                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Select Your Cell <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Building className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <select
                      required
                      value={signupCellId}
                      onChange={e => setSignupCellId(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    >
                      <option value="">Select your cell created by Admin</option>
                      {signupCells.map(cell => (
                        <option key={cell.id} value={cell.id}>{cell.name}</option>
                      ))}
                    </select>
                  </div>
                  {signupCells.length === 0 && (
                    <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-1">
                      No active cells are available yet. Please contact the administrator.
                    </p>
                  )}
                </div>

                {/* 2. Full Name (automatically becomes username) */}
                <div className="text-left">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                      Your Full Name <span className="text-rose-600 dark:text-rose-400">*</span>
                    </label>
                    {derivedUsername && (
                      <span className="text-[11px] font-bold text-[#166534] dark:text-[#6EE7B7] bg-[#DCFCE7] dark:bg-[#064E3B]/80 px-2 py-0.5 rounded-md border border-[#86EFAC] dark:border-[#059669]/60">
                        Username: <span className="text-[#0F3E30] dark:text-[#A7F3D0]">@{derivedUsername}</span>
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={regFullName}
                      onChange={e => setRegFullName(sanitizeFullName(e.target.value))}
                      placeholder="Enter your full name (e.g. Grace Mensah)"
                      className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    />
                  </div>
                  <p className="text-[10px] text-[#475569] dark:text-[#94A3B8] mt-1">
                    Your full name will automatically be your username {derivedUsername ? `(@${derivedUsername})` : ''}. No .com or email required.
                  </p>
                </div>

                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Gmail / Recovery Email <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      maxLength={254}
                      value={regEmail}
                      onChange={e => setRegEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    />
                  </div>
                  <p className="text-[10px] text-[#475569] dark:text-[#94A3B8] mt-1">
                    You can use FNI immediately. Verify this address to recover a forgotten password.
                  </p>
                </div>

                {/* 3. Create Password */}
                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Create Password <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={regPassword}
                      onChange={e => setRegPassword(e.target.value)}
                      placeholder="Create your password (min. 6 characters)"
                      className="w-full pl-9 pr-10 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-3 top-2.5 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399]" /> : <Eye className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />}
                    </button>
                  </div>
                </div>

                {/* 4. Confirm Password */}
                <div className="text-left">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                      Confirm Password <span className="text-rose-600 dark:text-rose-400">*</span>
                    </label>
                    {regPassword && regConfirmPassword && (
                      <span className={`text-[10px] font-bold ${regPassword === regConfirmPassword ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                        {regPassword === regConfirmPassword ? '✓ Passwords match' : '✗ Passwords do not match'}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <input
                      type={showRegConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={regConfirmPassword}
                      onChange={e => setRegConfirmPassword(e.target.value)}
                      placeholder="Confirm your password"
                      className="w-full pl-9 pr-10 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showRegConfirmPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowRegConfirmPassword(!showRegConfirmPassword)}
                      className="absolute right-3 top-2.5 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
                    >
                      {showRegConfirmPassword ? <EyeOff className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399]" /> : <Eye className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || signupCells.length === 0}
                  className="w-full mt-4 py-3.5 px-4 bg-[#0F3E30] hover:bg-[#164E3D] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white font-bold text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-[#0F3E30]/20 dark:shadow-[#10B981]/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.985]"
                >
                  <UserPlus className="w-4 h-4 text-[#86EFAC] dark:text-white" />
                  <span>{isLoading ? 'Creating your account...' : 'Create Leader Account'}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#86EFAC] dark:text-white" />
                </button>
              </form>

              {/* Already have an account link */}
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#2E3F55] text-center">
                <span className="text-xs text-[#475569] dark:text-[#94A3B8]">Already have an account? </span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setCurrentView('tutor-login');
                  }}
                  className="text-xs font-bold text-[#0F3E30] dark:text-[#34D399] hover:underline transition-colors cursor-pointer"
                >
                  Log In
                </button>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* 2. LOGIN PAGE (Select: Tutor vs Administrator)               */}
          {/* ============================================================ */}
          {currentView === 'login-select' && (
            <div className="space-y-4">
              <div className="border-b border-[#E2E8F0] dark:border-[#2E3F55] pb-3 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#064E3B]/80 border border-[#86EFAC] dark:border-[#059669]/60 text-[11px] font-bold text-[#166534] dark:text-[#6EE7B7] uppercase tracking-wider mb-2 shadow-xs">
                  <LogIn className="w-3.5 h-3.5 text-[#166534] dark:text-[#6EE7B7]" />
                  <span>Authorized Portal Access</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
                  Log In to FNI Cells Connect
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1 leading-relaxed">
                  Please select your account type:
                </p>
              </div>

              <div className="space-y-3 pt-1">
                {/* Option 1: LOG IN AS TUTOR */}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setCurrentView('tutor-login');
                  }}
                  className="w-full p-4 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#1A2638] hover:border-[#0F3E30] dark:hover:border-[#10B981] hover:bg-[#F0FDF4] dark:hover:bg-[#20334A] transition-all text-left flex items-center justify-between group cursor-pointer focus:outline-none hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] dark:bg-[#064E3B] text-[#166534] dark:text-[#34D399] flex items-center justify-center transition-all group-hover:scale-105">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                        Log In as Tutor
                      </div>
                      <div className="text-xs text-[#475569] dark:text-[#94A3B8]">
                        Tutor account for your registered cell
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] group-hover:translate-x-1.5 transition-transform" />
                </button>

                {/* Option 2: LOG IN AS ADMINISTRATOR */}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setCurrentView('admin-login');
                  }}
                  className="w-full p-4 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#1A2638] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:bg-[#F0F9FF] dark:hover:bg-[#1E2E44] transition-all text-left flex items-center justify-between group cursor-pointer focus:outline-none hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] dark:bg-[#1E3A5F] text-[#0369A1] dark:text-[#93C5FD] flex items-center justify-center transition-all group-hover:scale-105">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                        Log In as Administrator
                      </div>
                      <div className="text-xs text-[#475569] dark:text-[#94A3B8]">
                        Church Leadership & Oversight Access
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#0369A1] dark:text-[#93C5FD] group-hover:translate-x-1.5 transition-transform" />
                </button>
              </div>

              {/* Link to sign up if new */}
              <div className="fni-signup-prompt mt-4 p-4 rounded-2xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAF7] dark:bg-[#121E2E] text-left">
                <div className="fni-signup-prompt-copy mb-3">
                  <strong className="block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">New to FNI Cells Connect?</strong>
                  <span className="text-xs text-[#475569] dark:text-[#94A3B8]">Create your tutor account to get started.</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setSuccessNotice('');
                    setCurrentView('tutor-signup');
                  }}
                  className="fni-signup-prompt-action w-full py-3 px-4 bg-[#0F3E30] hover:bg-[#164E3D] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-[#86EFAC] dark:text-white" />
                  <span>Create account</span>
                  <ArrowRight className="w-4 h-4 text-[#86EFAC] dark:text-white" />
                </button>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* 3. TUTOR LOGIN FORM (Direct Supabase Auth)                   */}
          {/* ============================================================ */}
          {currentView === 'tutor-login' && (
            <div className="space-y-4">
              <div className="border-b border-[#E2E8F0] dark:border-[#2E3F55] pb-3 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#064E3B]/80 border border-[#86EFAC] dark:border-[#059669]/60 text-[11px] font-bold text-[#166534] dark:text-[#6EE7B7] uppercase tracking-wider mb-2 shadow-xs">
                  <Users className="w-3.5 h-3.5 text-[#166534] dark:text-[#6EE7B7]" />
                  <span>Tutor Authentication</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
                  Tutor Log In
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1 leading-relaxed">
                  Select your cell and registered name, then enter your password.
                </p>
              </div>

              <form onSubmit={handleTutorLogin} className="space-y-3.5">
                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Cell <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Building className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <select
                      required
                      value={loginCellId}
                      onChange={e => setLoginCellId(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    >
                      <option value="">Select your cell</option>
                      {signupCells.map(cell => <option key={cell.id} value={cell.id}>{cell.name}</option>)}
                    </select>
                  </div>
                </div>

                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Your Full Name or Username <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <input
                      type="text"
                      list="registered-cell-tutors"
                      required
                      value={loginTutorName}
                      onChange={e => setLoginTutorName(e.target.value)}
                      placeholder="Enter your full name or @username"
                      className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    />
                    <datalist id="registered-cell-tutors">
                      {loginTutors.map(tutor => (
                        <option key={tutor.id} value={tutor.name} />
                      ))}
                    </datalist>
                  </div>
                  {loginCellId && !directoryLoading && loginTutors.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">Quick select:</span>
                      {loginTutors.slice(0, 4).map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setLoginTutorName(t.name)}
                          className="text-[10px] font-semibold text-[#0F172A] dark:text-[#E2E8F0] bg-[#F1F5F9] dark:bg-[#1E293B] hover:bg-[#DCFCE7] dark:hover:bg-[#064E3B] hover:text-[#166534] dark:hover:text-[#6EE7B7] px-2.5 py-1 rounded-full border border-[#CBD5E1] dark:border-[#334155] transition-colors cursor-pointer"
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Password <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative group">
                    <Lock className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                    <input
                      type={showTutorPassword ? "text" : "password"}
                      required
                      value={loginPassword}
                      onChange={e => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-9 pr-10 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showTutorPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowTutorPassword(!showTutorPassword)}
                      className="absolute right-3 top-2.5 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
                    >
                      {showTutorPassword ? <EyeOff className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399]" /> : <Eye className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !loginCellId || !loginTutorName.trim() || !loginPassword}
                  className="w-full mt-4 py-3.5 px-4 bg-[#0F3E30] hover:bg-[#164E3D] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white font-bold text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-[#0F3E30]/20 dark:shadow-[#10B981]/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-[0.985]"
                >
                  <LogIn className="w-4 h-4 text-[#86EFAC] dark:text-white" />
                  <span>{isLoading ? 'Signing In...' : 'Log In'}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#86EFAC] dark:text-white" />
                </button>
              </form>

              {/* Password Recovery Section */}
              <div className="mt-4 rounded-2xl border border-[#E2E8F0] dark:border-[#2E3F55] bg-[#F8FAF7] dark:bg-[#121E2E] p-4 text-left space-y-2">
                <label className="block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Forgot your password?</label>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  Enter the verified email linked to your tutor account. A secure reset link will be sent if it is eligible.
                </p>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={tutorRecoveryEmail}
                    onChange={e => setTutorRecoveryEmail(e.target.value)}
                    placeholder="Your verified Gmail address"
                    className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30"
                  />
                </div>
                <button
                  type="button"
                  disabled={isSendingReset || !tutorRecoveryEmail.trim()}
                  onClick={() => handlePasswordReset(tutorRecoveryEmail)}
                  className="text-xs font-bold text-[#0F3E30] dark:text-[#38BDF8] hover:text-[#164E3D] dark:hover:text-[#7DD3FC] underline disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSendingReset ? 'Sending reset link...' : 'Send password reset link'}
                </button>
              </div>

              {/* New tutor link */}
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#2E3F55] text-center">
                <span className="text-xs text-[#475569] dark:text-[#94A3B8]">New tutor? </span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setCurrentView('tutor-signup');
                  }}
                  className="text-xs font-bold text-[#0F3E30] dark:text-[#34D399] hover:underline transition-colors cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* 4. ADMINISTRATOR LOGIN FORM (Strict Supabase Auth)           */}
          {/* ============================================================ */}
          {currentView === 'admin-login' && (
            <div className="fni-admin-signin-form space-y-4" aria-label="Admin Login">
              <div className="fni-admin-signin-brand flex items-center gap-3">
                <span className="font-bold text-2xl tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">FNI</span>
                <span className="h-5 w-px bg-[#CBD5E1] dark:bg-[#334155]" aria-hidden="true" />
                <span className="text-xs font-semibold tracking-wider text-[#0F3E30] dark:text-[#34D399] uppercase">Cells Connect</span>
              </div>
              <div className="border-b border-[#E2E8F0] dark:border-[#2E3F55] pb-4 text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F2FE] dark:bg-[#1E3A5F]/70 border border-[#BAE6FD] dark:border-[#38BDF8]/50 text-[11px] font-bold text-[#0369A1] dark:text-[#7DD3FC] uppercase tracking-wider mb-2 shadow-xs">
                  <Shield className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#7DD3FC]" />
                  <span className="fni-admin-signin-eyebrow">FNI ADMINISTRATOR ACCESS</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">Admin Login</h2>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] mt-1 leading-relaxed">Welcome back. Log in to your FNI administrator workspace.</p>
              </div>
              <div className="fni-admin-signin-mission rounded-2xl border border-[#E2E8F0] dark:border-[#2E3F55] bg-[#F8FAF7] dark:bg-[#121E2E] p-4 flex flex-col gap-1 text-left">
                <span className="font-bold text-sm text-[#0F172A] dark:text-[#F8FAFC]">Forerunners Network International</span>
                <span className="text-xs text-[#475569] dark:text-[#94A3B8]">A connected network. A shared mission.</span>
              </div>

              <form onSubmit={handleAdminLogin} className="space-y-3.5">
                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Username or email <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative group">
                    <Mail className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 group-focus-within:scale-110 transition-transform" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="Enter your administrator username"
                      className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="text-left">
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0] mb-1">
                    Password <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative group">
                    <Lock className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399] absolute left-3 top-3 group-focus-within:scale-110 transition-transform" />
                    <input
                      type={showAdminPassword ? "text" : "password"}
                      required
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full pl-9 pr-10 py-2.5 bg-white dark:bg-[#0C1119] border border-[#CBD5E1] dark:border-[#334155] rounded-xl text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] dark:placeholder-[#64748B] focus:border-[#0F3E30] dark:focus:border-[#10B981] focus:ring-2 focus:ring-[#0F3E30]/20 dark:focus:ring-[#10B981]/30 outline-none transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showAdminPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowAdminPassword(!showAdminPassword)}
                      className="absolute right-3 top-2.5 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] focus:outline-none cursor-pointer"
                    >
                      {showAdminPassword ? <EyeOff className="w-4 h-4 text-[#0F3E30] dark:text-[#34D399]" /> : <Eye className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-4 py-3.5 px-4 bg-[#0F3E30] hover:bg-[#164E3D] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white font-bold text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-[#0F3E30]/20 dark:shadow-[#10B981]/30 hover:shadow-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer group active:scale-[0.99] border border-[#0F3E30] dark:border-[#10B981]"
                >
                  <Shield className="w-4 h-4 text-[#86EFAC] dark:text-white" />
                  <span>{isLoading ? 'Logging in...' : 'Login'}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#86EFAC] dark:text-white group-hover:translate-x-1.5 transition-transform" />
                </button>
              </form>
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setCurrentView('login-select');
                  }}
                  className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8] hover:text-[#0F3E30] dark:hover:text-[#F8FAFC] transition-colors"
                >
                  ← Other login options
                </button>
                <button
                  type="button"
                  disabled={isSendingReset}
                  onClick={() => handlePasswordReset(adminEmail)}
                  className="text-xs font-semibold text-[#0F3E30] dark:text-[#38BDF8] hover:underline disabled:opacity-50"
                >
                  {isSendingReset ? 'Sending reset link...' : 'Forgot password?'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Subtle Minimal Footer Attribution */}
      <footer className="w-full text-center pb-2 z-10 pt-4">
        <p className="fni-auth-footer-copy text-[11px] font-semibold tracking-wider text-[#667085]/70 uppercase">
          {currentView === 'admin-login'
            ? 'Administrator access is provided by your ministry. Need an account? Contact your FNI leadership.'
            : 'Forerunners Network International • For Internal Ministry Use Only'}
        </p>
      </footer>
    </div>
  );
};
