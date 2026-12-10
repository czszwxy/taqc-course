import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Callout } from '../components/ui';
import { Icon } from '../components/icons';
import { useProgress } from '../features/progress/store';
import { ago } from '../features/sync/SyncSection';
import { ACCOUNTS_ENABLED } from '../features/account/client';
import { AccountError, accountSyncNow, useAccount, type AccountUser } from '../features/account/accountSync';
import { cancelReset, changePassword, setPasswordAfterReset, signIn, signOut, signUp } from '../features/account/auth';
import { MIN_PASSWORD_LENGTH, normalizeLogin, validatePasswordChange, validateSignIn, validateSignUp, type FieldErrors, type SignUpForm } from '../features/account/rules';
import { useCaptcha } from '../features/account/Captcha';
import { useT } from '../i18n';

/** `/account`: sign in, create an account (with email or login only), or — signed in — the account and its sync. */

const EMPTY_FORM: SignUpForm = { firstName: '', lastName: '', login: '', email: '', password: '', repeat: '', withEmail: true };

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: ReactNode };

function Field({ label, error, hint, ...input }: FieldProps): ReactElement {
  const id = useId();
  const described = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className={`input ${error ? 'border-bad' : ''}`} aria-invalid={Boolean(error)} aria-describedby={described || undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-bold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

function FormError({ message }: { message: string | null }): ReactElement | null {
  if (!message) return null;
  return (
    <div role="alert">
      <Callout tone="bad">{message}</Callout>
    </div>
  );
}

/** Field errors from a thrown error, or the error as a message above the form. */
function showError(e: unknown, setErrors: (errors: FieldErrors) => void, setFormError: (message: string) => void): void {
  if (e instanceof AccountError && e.field) {
    setErrors({ [e.field]: e.message });
    return;
  }
  setFormError(e instanceof Error ? e.message : String(e));
}

function DeviceProgressBox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }): ReactElement | null {
  const hasProgress = useProgress((s) => Object.keys(s.tasks).length + Object.keys(s.theoryRead).length > 0);
  const t = useT();
  if (!hasProgress) return null;
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {t.account.addDevice}
        <span className="block text-xs text-muted">{t.account.addDeviceNote}</span>
      </span>
    </label>
  );
}

function SignInForm({ presetLogin }: { presetLogin?: string }): ReactElement {
  const t = useT();
  const [identifier, setIdentifier] = useState(presetLogin ?? '');
  const [password, setPassword] = useState('');
  const [addDevice, setAddDevice] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsNewPassword, setNeedsNewPassword] = useState(false);
  const captcha = useCaptcha();

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setFormError(null);
    const found = validateSignIn(identifier, password, t.rules);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (captcha.missing) {
      setFormError(t.account.captchaNeeded);
      return;
    }
    setBusy(true);
    try {
      setNeedsNewPassword((await signIn(identifier, password, addDevice, captcha.token)) === 'new-password');
    } catch (err) {
      showError(err, setErrors, setFormError);
    } finally {
      captcha.renew();
      setBusy(false);
    }
  };

  const back = (): void => {
    setNeedsNewPassword(false);
    setPassword('');
  };

  if (needsNewPassword) return <NewPasswordStep login={normalizeLogin(identifier)} temporary={password} addDevice={addDevice} onCancel={back} />;
  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate>
      <FormError message={formError} />
      <Field
        label={t.account.identifier}
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        value={identifier}
        readOnly={Boolean(presetLogin)}
        onChange={(e) => setIdentifier(e.target.value)}
        error={errors.identifier}
      />
      <Field
        label={t.account.password}
        type="password"
        name="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
      />
      {!presetLogin && <DeviceProgressBox checked={addDevice} onChange={setAddDevice} />}
      {captcha.widget}
      <button className="btn btn-primary w-full justify-center" type="submit" disabled={busy}>
        {busy ? t.account.signingIn : t.account.signIn}
      </button>
    </form>
  );
}

/** After a sign-in with the owner's temporary password: the learner picks their own before anything else. */
function NewPasswordStep({ login, temporary, addDevice, onCancel }: { login: string; temporary: string; addDevice: boolean; onCancel: () => void }): ReactElement {
  const t = useT();
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const finished = useRef(false);
  const shown = useRef(false);

  // Leaving the step without a new password signs the temporary session out (a shared browser keeps nothing).
  // React's StrictMode unmounts and mounts again at once in development, so look again a moment later.
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      queueMicrotask(() => {
        if (!shown.current && !finished.current) void cancelReset();
      });
    };
  }, []);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setFormError(null);
    const found = validatePasswordChange(temporary, next, repeat, t.rules);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    // Set before the call: signing in replaces this page with the account view, which unmounts the step.
    finished.current = true;
    try {
      await setPasswordAfterReset(next, addDevice);
    } catch (err) {
      finished.current = false;
      showError(err, setErrors, setFormError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate>
      <h2 className="font-display text-lg font-bold">{t.account.newPasswordTitle}</h2>
      <p className="text-sm text-muted">{t.account.newPasswordNote}</p>
      {/* Lets password managers file the new password under the right login. */}
      <input type="text" name="username" autoComplete="username" value={login} readOnly hidden />
      <FormError message={formError} />
      <Field
        label={t.account.newPassword}
        type="password"
        autoComplete="new-password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        error={errors.password}
        hint={t.account.passwordHint(MIN_PASSWORD_LENGTH)}
      />
      <Field label={t.account.repeat} type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} error={errors.repeat} />
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? t.account.changingPassword : t.account.saveNewPassword}
        </button>
        <button className="btn btn-ghost" type="button" onClick={onCancel} disabled={busy}>
          {t.account.cancelNewPassword}
        </button>
      </div>
    </form>
  );
}

function SignUpFormView(): ReactElement {
  const t = useT();
  const [form, setForm] = useState<SignUpForm>(EMPTY_FORM);
  const [addDevice, setAddDevice] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<SignUpForm>): void => setForm((f) => ({ ...f, ...part }));
  const captcha = useCaptcha();

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setFormError(null);
    const found = validateSignUp(form, t.rules);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFormError(t.account.checkFields);
      return;
    }
    if (captcha.missing) {
      setFormError(t.account.captchaNeeded);
      return;
    }
    setBusy(true);
    try {
      await signUp(form, addDevice, captcha.token);
    } catch (err) {
      showError(err, setErrors, setFormError);
    } finally {
      captcha.renew();
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate>
      <FormError message={formError} />
      <fieldset>
        <legend className="label">{t.account.signUpWith}</legend>
        <div className="grid grid-cols-2 gap-2">
          {[
            { withEmail: true, label: t.account.email },
            { withEmail: false, label: t.account.loginOnly },
          ].map((option) => (
            <label
              key={String(option.withEmail)}
              className={`btn justify-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${form.withEmail === option.withEmail ? 'btn-primary' : 'btn-secondary'}`}
            >
              <input type="radio" name="way" className="sr-only" checked={form.withEmail === option.withEmail} onChange={() => set({ withEmail: option.withEmail })} />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t.account.firstName}
          name="given-name"
          autoComplete="given-name"
          value={form.firstName}
          onChange={(e) => set({ firstName: e.target.value })}
          error={errors.firstName}
        />
        <Field
          label={t.account.lastName}
          name="family-name"
          autoComplete="family-name"
          value={form.lastName}
          onChange={(e) => set({ lastName: e.target.value })}
          error={errors.lastName}
        />
      </div>
      <Field
        label={t.account.login}
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        value={form.login}
        onChange={(e) => set({ login: e.target.value })}
        error={errors.login}
        hint={t.account.loginHint(t.rules.loginRule)}
      />
      {form.withEmail && (
        <Field
          label={t.account.email}
          type="email"
          name="email"
          autoComplete="email"
          value={form.email}
          onChange={(e) => set({ email: e.target.value })}
          error={errors.email}
          hint={t.account.emailHint}
        />
      )}
      <Field
        label={t.account.password}
        type="password"
        name="new-password"
        autoComplete="new-password"
        value={form.password}
        onChange={(e) => set({ password: e.target.value })}
        error={errors.password}
        hint={t.account.passwordHint(MIN_PASSWORD_LENGTH)}
      />
      <Field
        label={t.account.repeat}
        type="password"
        name="repeat-password"
        autoComplete="new-password"
        value={form.repeat}
        onChange={(e) => set({ repeat: e.target.value })}
        error={errors.repeat}
      />
      <DeviceProgressBox checked={addDevice} onChange={setAddDevice} />
      {captcha.widget}
      <button className="btn btn-primary w-full justify-center" type="submit" disabled={busy}>
        {busy ? t.account.creating : t.account.create}
      </button>
    </form>
  );
}

function ChangePasswordForm({ login }: { login: string }): ReactElement {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const captcha = useCaptcha();

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setFormError(null);
    setDone(false);
    const found = validatePasswordChange(current, next, repeat, t.rules);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (captcha.missing) {
      setFormError(t.account.captchaNeeded);
      return;
    }
    setBusy(true);
    try {
      await changePassword(current, next, captcha.token);
      setCurrent('');
      setNext('');
      setRepeat('');
      setDone(true);
    } catch (err) {
      showError(err, setErrors, setFormError);
    } finally {
      captcha.renew();
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button className="btn btn-ghost mt-3" onClick={() => setOpen(true)} aria-expanded={false}>
        {t.account.changePassword}
      </button>
    );
  }
  return (
    <form className="enter mt-5 space-y-4 border-t border-line pt-5" onSubmit={(e) => void submit(e)} noValidate>
      <h2 className="font-display text-lg font-bold">{t.account.changePassword}</h2>
      {/* Lets password managers file the new password under the right login. */}
      <input type="text" name="username" autoComplete="username" value={login} readOnly hidden />
      <FormError message={formError} />
      {done && (
        <div role="status">
          <Callout tone="ok">{t.account.passwordChanged}</Callout>
        </div>
      )}
      <Field
        label={t.account.currentPassword}
        type="password"
        autoComplete="current-password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        error={errors.current}
      />
      <Field
        label={t.account.newPassword}
        type="password"
        autoComplete="new-password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        error={errors.password}
        hint={t.account.passwordHint(MIN_PASSWORD_LENGTH)}
      />
      <Field
        label={t.account.repeat}
        type="password"
        autoComplete="new-password"
        value={repeat}
        onChange={(e) => setRepeat(e.target.value)}
        error={errors.repeat}
      />
      {captcha.widget}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? t.account.changingPassword : t.account.changePassword}
      </button>
    </form>
  );
}

function SignedIn({ user }: { user: AccountUser }): ReactElement {
  const t = useT();
  const { status, error, errorKind, lastSyncedAt } = useAccount();
  const [busy, setBusy] = useState(false);
  const sessionEnded = status === 'error' && errorKind === 'session';

  const leave = async (): Promise<void> => {
    setBusy(true);
    try {
      const result = await signOut();
      const sure = result === 'unsynced' && confirm(t.account.unsyncedConfirm);
      if (sure) await signOut(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="font-display text-[1.9rem] font-bold">{t.account.yourAccount}</h1>
      <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">{t.account.name}</dt>
        <dd className="font-bold [overflow-wrap:anywhere]">
          {user.firstName} {user.lastName}
        </dd>
        <dt className="text-muted">{t.account.login}</dt>
        <dd className="font-mono [overflow-wrap:anywhere]">{user.login}</dd>
        <dt className="text-muted">{t.account.email}</dt>
        <dd className="[overflow-wrap:anywhere]">{user.email ?? t.account.noEmail}</dd>
      </dl>
      <p className="mt-4 text-sm text-muted" aria-live="polite">
        {status === 'syncing' ? t.account.syncing : t.account.syncedLine(ago(lastSyncedAt, t))}
      </p>
      {status === 'error' && error && (
        <div className="mt-3" role="alert">
          <Callout tone="bad">{error}</Callout>
        </div>
      )}
      {sessionEnded && (
        <div className="mt-4">
          <SignInForm presetLogin={user.login} />
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn btn-secondary" onClick={() => void accountSyncNow()} disabled={busy || status === 'syncing'}>
          {t.account.syncNow}
        </button>
        <button className="btn btn-ghost" onClick={() => void leave()} disabled={busy}>
          {t.account.signOut}
        </button>
      </div>
      <p className="mt-4 text-xs text-faint">{t.account.signOutNote}</p>
      {!sessionEnded && <ChangePasswordForm login={user.login} />}
    </>
  );
}

export function AccountPage(): ReactElement {
  const t = useT();
  const user = useAccount((s) => s.user);
  const [params, setParams] = useSearchParams();
  const signingUp = params.get('mode') === 'signup';

  if (!ACCOUNTS_ENABLED) {
    return (
      <div className="mx-auto max-w-md px-5 py-8">
        <div className="page p-6">
          <h1 className="font-display text-[1.9rem] font-bold">{t.account.accounts}</h1>
          <p className="mt-2 text-sm text-muted">
            {t.account.notSetUpBefore}
            <Link to="/settings" className="text-accent-fg underline">
              {t.account.notSetUpLink}
            </Link>
            {t.account.notSetUpAfter}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-5 py-8">
      <div className="page p-6">
        {user ? (
          <SignedIn user={user} />
        ) : (
          <>
            <h1 className="font-display text-[1.9rem] font-bold">{signingUp ? t.account.createTitle : t.account.signIn}</h1>
            <p className="hand mt-1">{t.account.tagline}</p>
            <div className="mt-5">{signingUp ? <SignUpFormView /> : <SignInForm />}</div>
            <p className="mt-5 text-sm text-muted">
              {signingUp ? t.account.already : t.account.newHere}
              <button type="button" className="font-bold text-accent-fg underline" onClick={() => setParams(signingUp ? {} : { mode: 'signup' })}>
                {signingUp ? t.account.signIn : t.account.createTitle}
              </button>
            </p>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-faint">
              <Icon name="user" size={14} /> {t.account.withoutAccount}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
