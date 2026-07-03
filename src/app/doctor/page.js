'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DoctorPortal() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [profile, setProfile] = useState(null);
  
  // Modal & notes state
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [prescription, setPrescription] = useState([]); // Array of { medicineName, dosage, frequency }
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [syncStatus, setSyncStatus] = useState(null);

  useEffect(() => {
    fetchSession();
    fetchAppointments();
    
    // Check url search params for calendar sync status
    const urlParams = new URLSearchParams(window.location.search);
    const sync = urlParams.get('calendar_sync');
    if (sync) {
      setSyncStatus(sync);
      // clean up URL search params
      window.history.replaceState({}, document.title, window.location.pathname);
    }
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

  const fetchAppointments = async () => {
    try {
      const res = await fetch('/api/doctor/appointments');
      if (!res.ok) throw new Error('Failed to load appointments');
      const data = await res.json();
      setAppointments(data.appointments || []);
      setProfile(data.doctorProfile);
    } catch (err) {
      console.error(err);
    }
  };

  const openNotesModal = (appt) => {
    setSelectedAppt(appt);
    setClinicalNotes('');
    setPrescription([{ medicineName: '', dosage: '', frequency: 'daily' }]);
    setError('');
    setShowNotesModal(true);
  };

  const handleAddMed = () => {
    setPrescription([...prescription, { medicineName: '', dosage: '', frequency: 'daily' }]);
  };

  const handleRemoveMed = (index) => {
    setPrescription(prescription.filter((_, idx) => idx !== index));
  };

  const handleMedChange = (index, field, value) => {
    const updated = [...prescription];
    updated[index][field] = value;
    setPrescription(updated);
  };

  const handleSubmitNotes = async (e) => {
    e.preventDefault();
    if (!clinicalNotes.trim()) {
      setError('Please fill in clinical notes.');
      return;
    }

    // Validate prescriptions are complete
    const incomplete = prescription.some((med) => !med.medicineName.trim() || !med.dosage.trim());
    if (incomplete) {
      setError('Please fill in all prescription details or delete empty rows.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/doctor/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentId: selectedAppt._id,
          clinicalNotes,
          prescription,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit clinical notes');
      }

      setShowNotesModal(false);
      fetchAppointments();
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
          <span>Welcome, <b>Dr. {user?.name}</b></span>
          <span className="badge-role role-doctor">Doctor</span>
          <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
            Logout
          </button>
        </div>
      </nav>

      <div style={{ maxWidth: '1200px', margin: '2rem auto', padding: '0 1.5rem' }}>
        
        {/* Sync banners */}
        {syncStatus === 'success' && (
          <div style={{ padding: '1rem', backgroundColor: 'var(--success-light)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: '10px', color: 'var(--urgency-low)', marginBottom: '1.5rem' }}>
            🎉 Google Calendar OAuth connected successfully! Appointments will sync in real-time.
          </div>
        )}
        {syncStatus === 'error' && (
          <div style={{ padding: '1rem', backgroundColor: 'var(--danger-light)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '10px', color: 'var(--urgency-high)', marginBottom: '1.5rem' }}>
            ⚠️ Failed to link Google Calendar. Please check your credentials in the environment setup.
          </div>
        )}

        {/* Doctor Dashboard Info */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem', alignItems: 'start' }}>
          
          {/* Main Appointment Area */}
          <section className="glass-panel" style={{ padding: '2rem' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '1.5rem' }}>
              📅 Patient Consultation Schedule
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {appointments.map((appt) => {
                const dateStr = new Date(appt.startTime).toLocaleDateString();
                const timeStr = new Date(appt.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                
                return (
                  <div key={appt._id} style={{ padding: '1.5rem', borderRadius: '14px', border: '1px solid var(--card-border)', backgroundColor: 'rgba(255,255,255,0.01)' }}>
                    
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                      <div>
                        <h3 style={{ fontSize: '1.1rem', color: '#fff' }}>{appt.patientId?.name}</h3>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Patient Email: {appt.patientId?.email}</span>
                      </div>
                      
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {appt.urgencyLevel && (
                          <span className={`badge-urgency ${
                            appt.urgencyLevel === 'High' ? 'urgency-high-badge' :
                            appt.urgencyLevel === 'Medium' ? 'urgency-medium-badge' : 'urgency-low-badge'
                          }`}>
                            Urgency: {appt.urgencyLevel}
                          </span>
                        )}
                        <span style={{
                          padding: '0.2rem 0.5rem',
                          fontSize: '0.75rem',
                          fontWeight: '700',
                          borderRadius: '4px',
                          backgroundColor: 
                            appt.status === 'CONFIRMED' ? 'var(--primary-light)' :
                            appt.status === 'COMPLETED' ? 'var(--success-light)' : 'var(--danger-light)',
                          color:
                            appt.status === 'CONFIRMED' ? '#60a5fa' :
                            appt.status === 'COMPLETED' ? '#34d399' : '#f87171'
                        }}>
                          {appt.status}
                        </span>
                      </div>
                    </div>

                    <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '1rem' }}>
                      📅 <b>{dateStr}</b> &bull; 🕒 <b>{timeStr}</b>
                    </p>

                    {/* Symptoms */}
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: '1rem', borderRadius: '8px', borderLeft: '3px solid var(--primary)', marginBottom: '1rem' }}>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        💬 <b>Symptoms reported:</b> {appt.symptoms}
                      </p>
                      {appt.chiefComplaint && (
                        <p style={{ fontSize: '0.85rem', color: '#60a5fa', marginTop: '0.5rem' }}>
                          🩺 <b>AI Chief Complaint:</b> {appt.chiefComplaint}
                        </p>
                      )}
                    </div>

                    {/* AI Suggested questions */}
                    {appt.suggestedQuestions && appt.suggestedQuestions.length > 0 && appt.status !== 'COMPLETED' && (
                      <div style={{ marginBottom: '1.25rem' }}>
                        <span style={{ fontSize: '0.8rem', color: 'var(--warning)', fontWeight: '600' }}>💡 Suggested Questions for Doctor:</span>
                        <ul style={{ margin: '0.3rem 0 0 1rem', paddingLeft: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                          {appt.suggestedQuestions.map((q, idx) => (
                            <li key={idx}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Completed clinical notes display */}
                    {appt.status === 'COMPLETED' && (
                      <div style={{ borderTop: '1px solid var(--card-border)', paddingTop: '1rem', marginTop: '1rem' }}>
                        <p style={{ fontSize: '0.85rem', color: '#34d399', fontWeight: '600', marginBottom: '0.25rem' }}>📄 Clinical Notes & Prescription:</p>
                        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', marginBottom: '0.75rem' }}>{appt.clinicalNotes}</p>
                        <ul style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', paddingLeft: '1rem' }}>
                          {appt.prescription.map((med, index) => (
                            <li key={index}><b>{med.medicineName}</b> ({med.dosage}) - {med.frequency.replace('_', ' ')}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Button trigger */}
                    {appt.status === 'CONFIRMED' && (
                      <button onClick={() => openNotesModal(appt)} className="btn btn-success" style={{ width: '100%', fontSize: '0.88rem', padding: '0.5rem' }}>
                        ✍️ Record Notes & Prescription
                      </button>
                    )}

                  </div>
                );
              })}
              {appointments.length === 0 && (
                <p style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '2rem' }}>No patient appointments scheduled.</p>
              )}
            </div>
          </section>

          {/* Side panel: Calendar Connect */}
          <section className="glass-panel" style={{ padding: '2rem' }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '1.25rem' }}>
              ⚙️ Integrations & Settings
            </h2>
            
            {profile?.googleAccessToken ? (
              <div style={{ backgroundColor: 'var(--success-light)', padding: '1.25rem', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                <p style={{ color: '#34d399', fontWeight: '600', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  🟢 Google Calendar Active
                </p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', marginTop: '0.5rem', lineHeight: '1.4' }}>
                  CareSync is successfully connected to your calendar. Confirmations, reschedules, and cancellations sync automatically.
                </p>
              </div>
            ) : (
              <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: '1.25rem', borderRadius: '12px', border: '1px dashed var(--card-border)' }}>
                <p style={{ color: 'var(--text-primary)', fontWeight: '600', fontSize: '0.9rem', marginBottom: '0.5rem' }}>
                  Sync Google Calendar
                </p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', marginBottom: '1rem', lineHeight: '1.4' }}>
                  Link your professional Google Calendar to automatically write appointments and send patient invites.
                </p>
                <a href="/api/auth/google" className="btn btn-primary" style={{ width: '100%', textDecoration: 'none', fontSize: '0.85rem', padding: '0.6rem' }}>
                  📅 Connect Calendar
                </a>
              </div>
            )}
          </section>
        </div>

      </div>

      {/* Record Notes Modal */}
      {showNotesModal && (
        <div className="modal-overlay">
          <div className="modal-content glass-panel" style={{ maxWidth: '650px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.25rem', color: '#fff' }}>
                Record Visit Details: {selectedAppt?.patientId?.name}
              </h3>
              <button
                onClick={() => setShowNotesModal(false)}
                style={{ background: 'none', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer' }}
                disabled={loading}
              >
                ✕
              </button>
            </div>

            {error && (
              <div style={{ padding: '0.75rem 1rem', backgroundColor: 'var(--danger-light)', color: 'var(--urgency-high)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                ⚠️ {error}
              </div>
            )}

            <form onSubmit={handleSubmitNotes}>
              
              {/* Symptoms review */}
              <div style={{ padding: '1rem', borderRadius: '8px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--card-border)', marginBottom: '1.25rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Symptoms reported:</span>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginTop: '0.2rem' }}>{selectedAppt?.symptoms}</p>
              </div>

              {/* Notes */}
              <div className="form-group">
                <label htmlFor="notes">Clinical Diagnosis Notes</label>
                <textarea
                  id="notes"
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  rows={4}
                  placeholder="Record your clinical findings, diagnosis details, and advice..."
                  required
                />
              </div>

              {/* Prescription builder */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <label style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--text-secondary)' }}>Prescribe Medications</label>
                  <button type="button" onClick={handleAddMed} className="btn btn-secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}>
                    + Add row
                  </button>
                </div>

                {prescription.map((med, index) => (
                  <div key={index} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 40px', gap: '0.75rem', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <input
                      type="text"
                      value={med.medicineName}
                      onChange={(e) => handleMedChange(index, 'medicineName', e.target.value)}
                      placeholder="Medicine Name"
                      required
                    />
                    <input
                      type="text"
                      value={med.dosage}
                      onChange={(e) => handleMedChange(index, 'dosage', e.target.value)}
                      placeholder="Dosage (e.g. 500mg)"
                      required
                    />
                    <select
                      value={med.frequency}
                      onChange={(e) => handleMedChange(index, 'frequency', e.target.value)}
                    >
                      <option value="daily">Once Daily</option>
                      <option value="twice_daily">Twice Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemoveMed(index)}
                      className="btn btn-danger"
                      style={{ padding: '0.5rem', fontSize: '0.85rem' }}
                      disabled={prescription.length === 1}
                    >
                      🗑
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
                <button type="button" onClick={() => setShowNotesModal(false)} className="btn btn-secondary" disabled={loading}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-success" disabled={loading}>
                  {loading ? 'Analyzing with AI & Saving...' : 'Complete Visit & Notify Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
