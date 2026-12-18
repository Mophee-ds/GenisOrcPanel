import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { ApiError, authApi } from '../api';
import type { User } from '../types';
import { APP_VERSION, formatClock } from '../utils';
import { WallpaperLayer } from './WallpaperLayer';

interface Props {
  mode: 'setup' | 'login' | 'locked';
  wallpaperRef: string;
  user?: User | null;
  onAuthenticated: (session: { accessToken: string; user: User }) => Promise<void>;
  onSwitchAccount?: () => void;
}

function errMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return '操作失败，请稍后重试';
}

export default function AuthScreen({ mode, wallpaperRef, user, onAuthenticated, onSwitchAccount }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setError('');
    setPassword('');
    setConfirm('');
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [mode]);

  const clock = useMemo(() => formatClock(now), [now]);

  function fail(msg: string) {
    setError(msg);
    setShake((s) => s + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    let payloadEmail = email.trim().toLowerCase();
    let payloadPassword = password;

    if (mode === 'locked' && user) payloadEmail = user.email;

    if (mode === 'setup') {
      if (!name.trim()) return fail('请填写显示名称');
      if (!/^\S+@\S+\.\S+$/.test(payloadEmail)) return fail('请输入有效的邮箱地址');
      if (password.length < 8) return fail('密码至少 8 位');
      if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return fail('密码需同时包含字母和数字');
      if (password !== confirm) return fail('两次输入的密码不一致');
    } else {
      if (!payloadEmail) return fail('请输入邮箱');
      if (!payloadPassword) return fail('请输入密码');
    }

    setBusy(true);
    try {
      const session =
        mode === 'setup'
          ? await authApi.setup({ email: payloadEmail, name: name.trim(), password: payloadPassword })
          : await authApi.login({ email: payloadEmail, password: payloadPassword });
      await onAuthenticated(session);
    } catch (err) {
      fail(errMessage(err));
      setPassword('');
      setConfirm('');
    } finally {
      setBusy(false);
    }
  }

  const isSetup = mode === 'setup';

  return (
    <div className="auth-screen">
      <div className="auth-bg">
        <WallpaperLayer wallpaperRef={wallpaperRef} />
      </div>

      <div className="auth-inner">
        {mode === 'locked' ? (
          <>
            <div className="auth-clock">{clock.time}</div>
            <div className="auth-clock-date">
              {clock.date} {clock.weekday}
            </div>
            <div className="auth-avatar" style={{ background: user?.avatarColor || '#0a84ff' }}>
              {(user?.name || '?').trim().slice(0, 1).toUpperCase()}
            </div>
            <div className="auth-title">{user?.name}</div>
            <div className="auth-sub">输入密码以解锁</div>
          </>
        ) : isSetup ? (
          <>
            <div className="auth-avatar logo">
              <ShieldCheck size={36} strokeWidth={1.8} />
            </div>
            <div className="auth-title">欢迎使用 GenisOrcPanel</div>
            <div className="auth-sub">首次启动，请创建管理员账户。它将拥有你的桌面、应用与设置的完全控制权。</div>
          </>
        ) : (
          <>
            <div className="auth-avatar logo">
              <svg width="40" height="40" viewBox="0 0 64 64" fill="none" aria-hidden>
                <circle cx="32" cy="32" r="17" fill="rgba(255,255,255,.95)" />
                <circle cx="32" cy="32" r="8.5" fill="#4f7cf7" />
              </svg>
            </div>
            <div className="auth-title">GenisOrcPanel</div>
            <div className="auth-sub">登录到你的 Mac 风格导航桌面</div>
          </>
        )}

        <form className="auth-form" onSubmit={submit} noValidate>
          {isSetup ? (
            <>
              <div className="auth-field">
                <input
                  className="auth-input"
                  placeholder="显示名称（例如：管理员）"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  maxLength={40}
                  autoFocus
                />
              </div>
              <div className="auth-field">
                <input
                  className="auth-input"
                  placeholder="邮箱地址"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  maxLength={120}
                />
              </div>
              <div className="auth-field">
                <input
                  ref={inputRef}
                  className="auth-input"
                  placeholder="密码（至少 8 位，含字母与数字）"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  maxLength={128}
                />
              </div>
              <div className="auth-field">
                <input
                  className="auth-input"
                  placeholder="确认密码"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  maxLength={128}
                />
              </div>
              {error ? (
                <div className="auth-err shake" key={shake}>
                  {error}
                </div>
              ) : null}
              <button className="auth-btn" type="submit" disabled={busy}>
                {busy ? <span className="spinner" style={{ width: 16, height: 16 }} /> : <UserPlus size={16} />}
                创建管理员账户并进入桌面
              </button>
              <div style={{ fontSize: 11.5, opacity: 0.62, lineHeight: 1.5, marginTop: 2 }}>
                账户与数据仅保存在你自己的服务器上
              </div>
            </>
          ) : (
            <>
              {mode === 'login' ? (
                <div className="auth-field">
                  <input
                    ref={inputRef}
                    className="auth-input"
                    placeholder="邮箱地址"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="username"
                    maxLength={120}
                  />
                </div>
              ) : null}
              <div className="auth-field has-btn">
                <input
                  ref={mode === 'locked' ? inputRef : undefined}
                  className="auth-input"
                  placeholder="密码"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  maxLength={128}
                />
                <button className="auth-go" type="submit" disabled={busy} aria-label="登录" title="登录">
                  {busy ? <span className="spinner" style={{ width: 14, height: 14 }} /> : <ArrowRight size={16} />}
                </button>
              </div>
              {error ? (
                <div className="auth-err shake" key={shake}>
                  {error}
                </div>
              ) : null}
            </>
          )}
        </form>

        {mode === 'locked' && onSwitchAccount ? (
          <button className="auth-link" onClick={onSwitchAccount}>
            切换账户
          </button>
        ) : null}
        {!isSetup ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 12, fontSize: 11.5, opacity: 0.55 }}>
            <KeyRound size={12} /> 登录凭据仅保存在此浏览器会话中
          </div>
        ) : null}
      </div>

      <div className="auth-foot">
        GenisOrcPanel · Mac Edition v{APP_VERSION} {mode === 'locked' && user ? `· ${user.email}` : '· 自托管导航桌面'}
      </div>
    </div>
  );
}
