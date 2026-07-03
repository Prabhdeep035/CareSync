'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminPortal() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [doctors, setDoctors] = useState([]);
  
  // Create doctor form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [specialization, setSpecialization] = useState('General Physician');
  const [workingHoursStart, setWorkingHoursStart] = useState('09:00');
  const [workingHoursEnd, setWorkingHoursEnd] = useState('17:00');
  const [slotDuration, setSlotDuration] = useState('30');
  
  // Leave manager state
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [newLeaveDay, setNewLeaveDay] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchSession();
    fetchDoctors();
  }, []);

  const fetchSession = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) {
        router.push('/login');
        return;
      }
      const data = await res.json();
      setUser(data.user);
    } catch (err) {
      router.push('/login');
    }
  };

  const fetchDoctors = async () => {
    try {
      const res = await fetch('/api/admin/doctors');
      if (!res.ok) throw new Error('Failed to load doctors');
      const data = await res.json();
      setDoctors(data.doctors || []);
      
      // If we had a doctor selected, update their reference to reflect latest leaveDays
      if (selectedDoctor) {
        const updated = (data.doctors || []).find((d) => d._id === selectedDoctor._id);
        if (updated) setSelectedDoctor(updated);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateDoctor = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const res = await fetch('/api/admin/doctors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          password,
          specialization,
          workingHoursStart,
          workingHoursEnd,
          slotDuration: parseInt(slotDuration),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create doctor');
      }

      setSuccess('Doctor profile created successfully!');
      setName('');
      setEmail('');
      setPassword('');
      fetchDoctors();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddLeave = async (e) => {
    e.preventDefault();
    if (!newLeaveDay) return;

    // Check duplicate
    const currentLeaves = selectedDoctor.leaveDays ? selectedDoctor.leaveDays : [];
    if (currentLeaves.includes(newLeaveDay)) {
      setError('Doctor is already on leave on this date.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    const updatedLeaves = [...currentLeaves, newLeaveDay].sort();

    try {
      const res = await fetch('/api/admin/doctors', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctorId: selectedDoctor._id,
          leaveDays: updatedLeaves,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update leave schedule');
      }

      setSuccess(`Success: Added leave on ${newLeaveDay}. Overlapping bookings cancelled and patients notified.`);
      setNewLeaveDay('');
      await fetchDoctors();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveLeave = async (leaveDay) => {
    setLoading(true);
    setError('');
    setSuccess('');

    const currentLeaves = selectedDoctor.leaveDays || [];
    const updatedLeaves = currentLeaves.filter((day) => day !== leaveDay);

    try {
      const res = await fetch('/api/admin/doctors', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctorId: selectedDoctor._id,
          leaveDays: updatedLeaves,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to remove leave day');
      }

      setSuccess(`Removed leave day: ${leaveDay}. Slots are now open again.`);
      await fetchDoctors();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };

  return (
    <div>
      {/* Navbar */}
      <nav className="navbar">
        <div className="nav-brand">CareSync</div>
        <div className="nav-user" style={{ gap: '1.5rem' }}>
          <span>Welcome, <b>{user?.name}</b></span>
          <span className="badge-role role-admin">Administrator</span>
          <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
            Logout
          </button>
        </div>
      </nav>

      <div style={{ maxWidth: '1200px', margin: '2rem auto', padding: '0 1.5rem', display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '2rem' }}>
        
        {/* Left Column: Create Doctor Form */}
        <div>
          <section className="glass-panel" style={{ padding: '2rem' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '1.5rem', color: '#fff' }}>
              👤 Create Doctor Profile
            </h2>

            {error && !selectedDoctor && (
              <div style={{ padding: '0.75rem 1rem', backgroundColor: 'var(--danger-light)', color: 'var(--urgency-high)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                ⚠️ {error}
              </div>
            )}

            {success && !selectedDoctor && (
              <div style={{ padding: '0.75rem 1rem', backgroundColor: 'var(--success-light)', color: 'var(--urgency-low)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                🎉 {success}
              </div>
            )}

            <form onSubmit={handleCreateDoctor}>
              <div className="form-group">
                <label htmlFor="name">Doctor's Full Name</label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Dr. Jane Smith"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="email">Email Address</label>
                <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. janesmith@clinic.com"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  type="password"
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="specialization">Medical Specialization</label>
                <input
                  type="text"
                  id="specialization"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="e.g. Cardiologist, Pediatrician"
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label htmlFor="workingHoursStart">Working Start</label>
                  <input
                    type="time"
                    id="workingHoursStart"
                    value={workingHoursStart}
                    onChange={(e) => setWorkingHoursStart(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="workingHoursEnd">Working End</label>
                  <input
                    type="time"
                    id="workingHoursEnd"
                    value={workingHoursEnd}
                    onChange={(e) => setWorkingHoursEnd(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="slotDuration">Consultation Slot Duration</label>
                <select id="slotDuration" value={slotDuration} onChange={(e) => setSlotDuration(e.target.value)}>
                  <option value="15">15 minutes</option>
                  <option value="30">30 minutes</option>
                  <option value="45">45 minutes</option>
                  <option value="60">60 minutes</option>
                </select>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }} disabled={loading}>
                {loading ? 'Creating Profile...' : 'Create Doctor Account'}
              </button>
            </form>
          </section>
        </div>

        {/* Right Column: Manage Leave Calendar / View Doctors */}
        <div>
          <section className="glass-panel" style={{ padding: '2rem', minHeight: '520px' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '1.5rem', color: '#fff' }}>
              🏥 Manage Doctor Leaves & Schedules
            </h2>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Select a doctor to view their working profile, set custom leave schedules, and run leaf conflicts processing.
            </p>

            {/* Doctors list selection */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '2rem' }}>
              {doctors.map((doc) => (
                <div
                  key={doc._id}
                  onClick={() => {
                    setSelectedDoctor(doc);
                    setError('');
                    setSuccess('');
                  }}
                  style={{
                    padding: '1rem 1.25rem',
                    borderRadius: '12px',
                    backgroundColor: selectedDoctor?._id === doc._id ? 'var(--primary-light)' : 'rgba(255,255,255,0.01)',
                    border: `1px solid ${selectedDoctor?._id === doc._id ? 'var(--primary)' : 'var(--card-border)'}`,
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div>
                    <h4 style={{ color: '#fff', fontSize: '0.95rem' }}>Dr. {doc.userId?.name}</h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{doc.specialization} &bull; {doc.workingHoursStart} - {doc.workingHoursEnd} ({doc.slotDuration} min)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {(doc.leaveDays || []).length} leave days
                    </span>
                    <span>→</span>
                  </div>
                </div>
              ))}
              {doctors.length === 0 && (
                <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>No doctor accounts registered.</p>
              )}
            </div>

            {/* Selected Doctor Leave Management panel */}
            {selectedDoctor && (
              <div style={{ borderTop: '1px solid var(--card-border)', paddingTop: '2rem' }}>
                <h3 style={{ fontSize: '1.2rem', color: '#fbbf24', marginBottom: '1rem' }}>
                  Calendar: Dr. {selectedDoctor.userId?.name}
                </h3>

                {error && selectedDoctor && (
                  <div style={{ padding: '0.75rem 1rem', backgroundColor: 'var(--danger-light)', color: 'var(--urgency-high)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                    ⚠️ {error}
                  </div>
                )}

                {success && selectedDoctor && (
                  <div style={{ padding: '0.75rem 1rem', backgroundColor: 'var(--success-light)', color: 'var(--urgency-low)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                    🎉 {success}
                  </div>
                )}

                {/* Add leave form */}
                <form onSubmit={handleAddLeave} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '1rem', alignItems: 'flex-end', marginBottom: '1.5rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Schedule New Leave Day</label>
                    <input
                      type="date"
                      min={new Date().toISOString().split('T')[0]}
                      value={newLeaveDay}
                      onChange={(e) => setNewLeaveDay(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ height: '42px' }} disabled={loading}>
                    {loading ? 'Processing...' : 'Mark Leave'}
                  </button>
                </form>

                {/* Info banner */}
                <div style={{ padding: '0.75rem 1rem', backgroundColor: 'var(--warning-light)', color: 'var(--warning)', borderRadius: '8px', fontSize: '0.78rem', lineHeight: '1.4', marginBottom: '1.5rem' }}>
                  <b>💡 Leave Conflicts Resolution:</b> Marking a leave day will automatically cancel all active patient bookings on that date, notify patients via email queue, and delete Google Calendar invites.
                </div>

                {/* Current leaves list */}
                <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>Current Scheduled Leave Days:</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {(selectedDoctor.leaveDays || []).map((day) => (
                    <div
                      key={day}
                      style={{
                        padding: '0.4rem 0.8rem',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(239, 68, 68, 0.05)',
                        border: '1px solid rgba(239, 68, 68, 0.2)',
                        color: 'var(--urgency-high)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.82rem',
                      }}
                    >
                      <span>📅 {day}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveLeave(day)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--urgency-high)',
                          cursor: 'pointer',
                          fontWeight: '700',
                          fontSize: '0.9rem',
                        }}
                        disabled={loading}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  {(selectedDoctor.leaveDays || []).length === 0 && (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No leaves scheduled.</p>
                  )}
                </div>

              </div>
            )}
          </section>
        </div>

      </div>
    </div>
  );
}
