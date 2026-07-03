'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function PatientPortal() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [reminders, setReminders] = useState([]);
  
  // Search and Booking State
  const [searchSpecialty, setSearchSpecialty] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [bookingDate, setBookingDate] = useState('');
  const [availableSlots, setAvailableSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [symptoms, setSymptoms] = useState('');
  
  // Hold & Booking Wizard Status
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bookingStep, setBookingStep] = useState(1); // 1: Symptoms & Hold, 2: Hold Active, 3: Success
  const [pendingAppointmentId, setPendingAppointmentId] = useState(null);
  const [holdTimer, setHoldTimer] = useState(600); // 10 minutes in seconds
  const [bookingError, setBookingError] = useState('');
  const [loadingAction, setLoadingAction] = useState(false);
  
  const timerRef = useRef(null);

  useEffect(() => {
    fetchSession();
    fetchDoctors();
    fetchAppointmentsAndReminders();
    
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Timer countdown for slot hold
  useEffect(() => {
    if (bookingStep === 2 && holdTimer > 0) {
      timerRef.current = setInterval(() => {
        setHoldTimer((prev) => prev - 1);
      }, 1000);
    } else if (holdTimer === 0) {
      clearInterval(timerRef.current);
      setBookingError('Your reservation hold has expired. Please select the slot again.');
      setBookingStep(1);
    }

    return () => clearInterval(timerRef.current);
  }, [bookingStep, holdTimer]);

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

  const fetchDoctors = async (specialty = '') => {
    try {
      const url = specialty 
        ? `/api/patient/doctors?specialization=${encodeURIComponent(specialty)}`
        : '/api/patient/doctors';
      const res = await fetch(url);
      const data = await res.json();
      setDoctors(data.doctors || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAppointmentsAndReminders = async () => {
    try {
      // Fetch appointments
      const res = await fetch('/api/patient/appointments');
      const data = await res.json();
      setAppointments(data.appointments || []);

      // Filter active reminders from appointments
      const activeReminders = [];
      (data.appointments || []).forEach((appt) => {
        if (appt.status === 'COMPLETED' && appt.prescription && appt.prescription.length > 0) {
          appt.prescription.forEach((med) => {
            activeReminders.push({
              medicineName: med.medicineName,
              dosage: med.dosage,
              frequency: med.frequency,
              doctorName: appt.doctorDetails?.name || 'Doctor',
              appointmentId: appt._id,
            });
          });
        }
      });
      setReminders(activeReminders);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchSpecialty(val);
    fetchDoctors(val);
  };

  const handleSelectDoctor = (doc) => {
    setSelectedDoctor(doc);
    setBookingDate('');
    setAvailableSlots([]);
    setSelectedSlot(null);
    setBookingError('');
  };

  const handleDateChange = async (e) => {
    const dateVal = e.target.value;
    setBookingDate(dateVal);
    setAvailableSlots([]);
    setSelectedSlot(null);
    
    if (!dateVal || !selectedDoctor) return;

    setLoadingSlots(true);
    try {
      const res = await fetch(`/api/patient/doctors?doctorId=${selectedDoctor.userId._id}&date=${dateVal}`);
      const data = await res.json();
      setAvailableSlots(data.slots || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSlots(false);
    }
  };

  const startBookingFlow = (slot) => {
    setSelectedSlot(slot);
    setSymptoms('');
    setBookingError('');
    setBookingStep(1);
    setHoldTimer(600);
    setShowBookingModal(true);
  };

  const handleHoldSlot = async () => {
    if (!symptoms.trim()) {
      setBookingError('Please enter your symptoms so the AI can analyze urgency.');
      return;
    }

    setLoadingAction(true);
    setBookingError('');

    try {
      const res = await fetch('/api/patient/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctorId: selectedDoctor.userId._id,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
          symptoms,
          confirm: false,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reserve slot');
      }

      setPendingAppointmentId(data.appointmentId);
      setBookingStep(2);
      setHoldTimer(600);
    } catch (err) {
      setBookingError(err.message);
    } finally {
      setLoadingAction(false);
    }
  };

  const handleConfirmBooking = async () => {
    setLoadingAction(true);
    setBookingError('');

    try {
      const res = await fetch('/api/patient/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentId: pendingAppointmentId,
          symptoms,
          confirm: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to confirm appointment');
      }

      setBookingStep(3);
      fetchAppointmentsAndReminders();
    } catch (err) {
      setBookingError(err.message);
    } finally {
      setLoadingAction(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };

  const formatTime = (timeStr) => {
    return new Date(timeStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  };

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div>
      {/* Navbar */}
      <nav className="navbar">
        <div className="nav-brand">CareSync</div>
        <div className="nav-user" style={{ gap: '1.5rem' }}>
          <span>Welcome, <b>{user?.name}</b></span>
          <span className="badge-role role-patient">Patient</span>
          <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
            Logout
          </button>
        </div>
      </nav>

      <div style={{ maxWidth: '1200px', margin: '2rem auto', padding: '0 1.5rem', display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '2rem' }}>
        
        {/* Left Column: Doctor Search & Booking */}
        <div>
          <section className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              🔍 Book an Appointment
            </h2>
            
            {/* Specialty Search */}
            <div className="form-group">
              <label>Search Doctor by Specialization</label>
              <input
                type="text"
                value={searchSpecialty}
                onChange={handleSearchChange}
                placeholder="e.g. General Physician, Dermatologist, Cardiologist"
              />
            </div>

            {/* Doctors Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem', marginTop: '1.5rem' }}>
              {doctors.map((doc) => (
                <div
                  key={doc._id}
                  onClick={() => handleSelectDoctor(doc)}
                  style={{
                    padding: '1.25rem',
                    borderRadius: '12px',
                    backgroundColor: selectedDoctor?._id === doc._id ? 'var(--primary-light)' : 'rgba(255,255,255,0.02)',
                    border: `1px solid ${selectedDoctor?._id === doc._id ? 'var(--primary)' : 'var(--card-border)'}`,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <h4 style={{ color: '#fff', fontSize: '1rem', marginBottom: '0.25rem' }}>Dr. {doc.userId?.name}</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>{doc.specialization}</p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Hours: {doc.workingHoursStart} - {doc.workingHoursEnd}</p>
                </div>
              ))}
              {doctors.length === 0 && (
                <p style={{ color: 'var(--text-muted)', gridColumn: '1 / -1' }}>No doctors found.</p>
              )}
            </div>

            {/* Date & Slot selection */}
            {selectedDoctor && (
              <div style={{ marginTop: '2.5rem', paddingTop: '2rem', borderTop: '1px solid var(--card-border)' }}>
                <h3 style={{ fontSize: '1.15rem', color: '#60a5fa', marginBottom: '1.25rem' }}>
                  Select Slots for Dr. {selectedDoctor.userId?.name}
                </h3>
                
                <div className="form-group" style={{ maxWidth: '300px' }}>
                  <label>Appointment Date</label>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={bookingDate}
                    onChange={handleDateChange}
                  />
                </div>

                {loadingSlots ? (
                  <p style={{ color: 'var(--text-secondary)' }}>Calculating live slots...</p>
                ) : (
                  bookingDate && (
                    <div>
                      <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>Available Time Slots:</h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                        {availableSlots.map((slot, index) => (
                          <button
                            key={index}
                            onClick={() => startBookingFlow(slot)}
                            className="btn btn-secondary"
                            style={{
                              padding: '0.5rem 1rem',
                              fontSize: '0.85rem',
                              backgroundColor: 'rgba(59, 130, 246, 0.05)',
                              borderColor: 'rgba(59, 130, 246, 0.2)',
                            }}
                          >
                            🕒 {formatTime(slot.startTime)}
                          </button>
                        ))}
                        {availableSlots.length === 0 && (
                          <p style={{ color: 'var(--text-muted)' }}>No slots available. Doctor is either fully booked or on leave on this date.</p>
                        )}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </section>

          {/* Active Medication Reminders */}
          <section className="glass-panel" style={{ padding: '2rem' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              💊 Active Medication Schedule
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
              {reminders.map((rem, i) => (
                <div key={i} style={{ padding: '1.25rem', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.03)', border: '1px solid rgba(16, 185, 129, 0.1)' }}>
                  <h4 style={{ color: '#34d399', fontSize: '1.05rem', marginBottom: '0.5rem' }}>{rem.medicineName}</h4>
                  <p style={{ color: 'var(--text-primary)', fontSize: '0.9rem', marginBottom: '0.25rem' }}>Dosage: <b>{rem.dosage}</b></p>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '0.5rem' }}>Frequency: <b>{rem.frequency.replace('_', ' ')}</b></p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Prescribed by: Dr. {rem.doctorName}</p>
                </div>
              ))}
              {reminders.length === 0 && (
                <p style={{ color: 'var(--text-muted)', gridColumn: '1 / -1' }}>No active medication schedules logged.</p>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Appointment History */}
        <div>
          <section className="glass-panel" style={{ padding: '2rem', minHeight: '500px' }}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              📅 Appointment History
            </h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {appointments.map((appt) => {
                const dateVal = new Date(appt.startTime).toLocaleDateString();
                const timeVal = new Date(appt.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                
                return (
                  <div key={appt._id} style={{ padding: '1.25rem', borderRadius: '12px', border: '1px solid var(--card-border)', background: 'rgba(255,255,255,0.01)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                      <div>
                        <h4 style={{ fontSize: '0.95rem', color: '#fff' }}>Dr. {appt.doctorDetails?.name}</h4>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{appt.doctorDetails?.specialization}</span>
                      </div>
                      <span style={{
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.7rem',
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

                    <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                      📅 {dateVal} &bull; 🕒 {timeVal}
                    </p>

                    {/* AI pre-visit urgency display */}
                    {appt.urgencyLevel && (
                      <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>AI Urgency:</span>
                        <span className={`badge-urgency ${
                          appt.urgencyLevel === 'High' ? 'urgency-high-badge' :
                          appt.urgencyLevel === 'Medium' ? 'urgency-medium-badge' : 'urgency-low-badge'
                        }`}>
                          {appt.urgencyLevel}
                        </span>
                      </div>
                    )}

                    {appt.chiefComplaint && (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem', padding: '0.4rem', borderRadius: '4px', background: 'rgba(255,255,255,0.02)', borderLeft: '3px solid var(--primary)' }}>
                        💬 <b>AI Summary:</b> {appt.chiefComplaint}
                      </p>
                    )}

                    {/* Post visit patient summary display */}
                    {appt.status === 'COMPLETED' && appt.postVisitSummary && (
                      <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--card-border)' }}>
                        <span style={{ fontSize: '0.8rem', color: '#34d399', fontWeight: '600' }}>📄 AI Post-Visit Summary:</span>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', marginTop: '0.4rem', lineHeight: '1.4' }}>
                          {appt.postVisitSummary}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
              {appointments.length === 0 && (
                <p style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '2rem' }}>No appointment history found.</p>
              )}
            </div>
          </section>
        </div>

      </div>

      {/* Booking Dialog Modal */}
      {showBookingModal && (
        <div className="modal-overlay">
          <div className="modal-content glass-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.25rem', color: '#fff' }}>
                {bookingStep === 1 && 'Describe Your Symptoms'}
                {bookingStep === 2 && 'Slot Reserved! Confirm Details'}
                {bookingStep === 3 && 'Booking Confirmed! 🎉'}
              </h3>
              <button
                onClick={() => setShowBookingModal(false)}
                style={{ background: 'none', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer' }}
                disabled={loadingAction}
              >
                ✕
              </button>
            </div>

            {bookingError && (
              <div style={{ padding: '0.75rem 1rem', backgroundColor: 'var(--danger-light)', color: 'var(--urgency-high)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                ⚠️ {bookingError}
              </div>
            )}

            {bookingStep === 1 && (
              <div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
                  Please share your symptoms. Our clinic assistant uses AI to analyze urgency and prepare doctor briefing notes before you arrive.
                </p>
                <div className="form-group">
                  <label htmlFor="symptoms">Symptoms Description</label>
                  <textarea
                    id="symptoms"
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    rows={4}
                    placeholder="Describe your symptoms (e.g. chest tightness, fever for 3 days, headaches, etc.)"
                    required
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1.5rem' }}>
                  <button onClick={() => setShowBookingModal(false)} className="btn btn-secondary" disabled={loadingAction}>
                    Cancel
                  </button>
                  <button onClick={handleHoldSlot} className="btn btn-primary" disabled={loadingAction}>
                    {loadingAction ? 'Reserving Slot...' : 'Lock Slot & Continue'}
                  </button>
                </div>
              </div>
            )}

            {bookingStep === 2 && (
              <div style={{ textAlign: 'center' }}>
                <div style={{ width: '80px', height: '80px', borderRadius: '50%', border: '4px solid var(--warning)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem auto' }}>
                  <span style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--warning)' }}>
                    {formatTimer(holdTimer)}
                  </span>
                </div>
                <p style={{ color: '#fff', fontWeight: '600', marginBottom: '0.5rem' }}>
                  This slot is locked for you!
                </p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '400px', margin: '0 auto 1.5rem auto', lineHeight: '1.4' }}>
                  We have reserved this time on our servers. Please click **Confirm Booking** to finalize the calendar appointment and generate your doctor briefing.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                  <button onClick={() => setShowBookingModal(false)} className="btn btn-secondary" disabled={loadingAction}>
                    Cancel
                  </button>
                  <button onClick={handleConfirmBooking} className="btn btn-success" disabled={loadingAction}>
                    {loadingAction ? 'Finalizing Booking...' : 'Confirm Booking'}
                  </button>
                </div>
              </div>
            )}

            {bookingStep === 3 && (
              <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: 'var(--success-light)', border: '2px solid var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem auto' }}>
                  <span style={{ fontSize: '1.5rem' }}>✓</span>
                </div>
                <p style={{ color: '#fff', fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.5rem' }}>
                  Your Visit is Confirmed!
                </p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '380px', margin: '0 auto 1.5rem auto', lineHeight: '1.4' }}>
                  We have created a calendar event and invited your email. Your doctor will review the AI symptom briefing before your appointment time.
                </p>
                <button onClick={() => setShowBookingModal(false)} className="btn btn-primary">
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
