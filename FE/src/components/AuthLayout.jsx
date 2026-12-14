/**
 * Shared shell for the authentication pages: brand panel on the left,
 * form card on the right. Collapses to a single column on small screens.
 */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <main className="auth-layout">
      <section className="auth-brand" aria-hidden="true">
        <div className="auth-brand__logo">
          <span className="auth-brand__mark">+</span>
          <span>MediSync2</span>
        </div>
        <h1 className="auth-brand__headline">Your medication schedule, in sync.</h1>
        <p className="auth-brand__text">
          Track daily doses and spot potentially unsafe medication combinations in one
          calm, simple workspace.
        </p>
        <ul className="auth-brand__list">
          <li>Simple daily schedule</li>
          <li>Interaction awareness</li>
          <li>Your records, private to your account</li>
        </ul>
        <p className="auth-brand__note">
          Educational project — not a substitute for professional medical advice.
        </p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <header className="auth-card__header">
            <h2 className="auth-card__title">{title}</h2>
            {subtitle ? <p className="auth-card__subtitle">{subtitle}</p> : null}
          </header>
          {children}
          {footer ? <footer className="auth-card__footer">{footer}</footer> : null}
        </div>
      </section>
    </main>
  );
}
