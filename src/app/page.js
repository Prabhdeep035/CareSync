import Link from 'next/link';

export default function Home() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <header className="navbar">
        <div className="nav-brand">CareSync</div>
        <div className="nav-user">
          <Link href="/login" className="btn btn-secondary">Sign In</Link>
          <Link href="/register" className="btn btn-primary">Get Started</Link>
        </div>
      </header>

      {/* Hero Section */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem 1.5rem', maxWidth: '1200px', margin: '0 auto' }}>
        <section style={{ textAlign: 'center', marginBottom: '4rem', marginTop: '2rem' }}>
          <h1 style={{ fontSize: '3.5rem', fontWeight: 800, marginBottom: '1.5rem', lineHeight: '1.1', background: 'linear-gradient(135deg, #ffffff 0%, #a5f3fc 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Smart Clinic Booking &<br />Intelligent Follow-Up Reminders
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.25rem', maxWidth: '700px', margin: '0 auto', lineHeight: '1.6' }}>
            A healthcare platform that bridges patient care and clinical workflows using AI symptom summaries, instant Google Calendar invites, and automated medication reminders.
          </p>
        </section>

        {/* Portals Cards */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '2rem', width: '100%', marginBottom: '4rem' }}>
          
          {/* Patient Portal */}
          <div className="glass-panel" style={{ padding: '2.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '380px', transition: 'transform 0.3s ease' }}>
            <div>
              <div style={{ width: '50px', height: '50px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                <span style={{ fontSize: '1.5rem' }}>🩹</span>
              </div>
              <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#60a5fa' }}>Patient Portal</h2>
              <ul style={{ color: 'var(--text-secondary)', listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.95rem' }}>
                <li>✨ Search experienced doctors by specialization</li>
                <li>✨ Select slots with live availability checker</li>
                <li>✨ Fill symptom form to generate AI pre-visit urgency assessments</li>
                <li>✨ Access post-visit medical notes and prescription logs</li>
              </ul>
            </div>
            <Link href="/patient" className="btn btn-primary" style={{ marginTop: '2rem', width: '100%' }}>
              Patient Dashboard
            </Link>
          </div>

          {/* Doctor Portal */}
          <div className="glass-panel" style={{ padding: '2.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '380px', transition: 'transform 0.3s ease' }}>
            <div>
              <div style={{ width: '50px', height: '50px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                <span style={{ fontSize: '1.5rem' }}>🩺</span>
              </div>
              <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#34d399' }}>Doctor Portal</h2>
              <ul style={{ color: 'var(--text-secondary)', listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.95rem' }}>
                <li>✨ Google Calendar integration with OAuth 2.0</li>
                <li>✨ Review patient symptoms and AI urgency levels before visits</li>
                <li>✨ Add clinical notes and digitize prescriptions easily</li>
                <li>✨ Automatic patient-friendly post-visit summarizer</li>
              </ul>
            </div>
            <Link href="/doctor" className="btn btn-success" style={{ marginTop: '2rem', width: '100%' }}>
              Doctor Dashboard
            </Link>
          </div>

          {/* Admin Portal */}
          <div className="glass-panel" style={{ padding: '2.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '380px', transition: 'transform 0.3s ease' }}>
            <div>
              <div style={{ width: '50px', height: '50px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
                <span style={{ fontSize: '1.5rem' }}>🏢</span>
              </div>
              <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#fbbf24' }}>Admin Portal</h2>
              <ul style={{ color: 'var(--text-secondary)', listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.95rem' }}>
                <li>✨ Create and manage doctor accounts and specialities</li>
                <li>✨ Configure custom doctor working hours and slot durations</li>
                <li>✨ Manage doctor leave schedules</li>
                <li>✨ Live conflict-cancelling and email notifies for leaves</li>
              </ul>
            </div>
            <Link href="/admin" className="btn btn-secondary" style={{ marginTop: '2rem', width: '100%', borderColor: 'rgba(251, 191, 36, 0.3)' }}>
              Admin Dashboard
            </Link>
          </div>

        </section>
      </main>

      {/* Footer */}
      <footer style={{ borderTop: '1px solid var(--card-border)', padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
        &copy; {new Date().getFullYear()} CareSync. Built for Unthinkable healthcare management assignment.
      </footer>
    </div>
  );
}
