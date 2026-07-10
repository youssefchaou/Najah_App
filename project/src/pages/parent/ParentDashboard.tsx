import { useState, useEffect } from 'react';
import { Users, CalendarCheck, BookOpen, Truck, Calendar, MapPin, Clock, Filter } from 'lucide-react';
import Layout from '../../components/Layout';
import StatCard from '../../components/StatCard';
import MapTracking from '../../components/MapTracking';
import { useAuth } from '../../contexts/AuthContext';
import { supabase, Student, Class, Attendance, Grade, Homework, TransportNotification, SchoolEvent } from '../../lib/supabase';

type Section = 'dashboard' | 'students' | 'attendance' | 'grades' | 'transport' | 'events';

const nav = [
  { icon: <Users className="w-5 h-5" />, label: 'Tableau de bord', id: 'dashboard' },
  { icon: <Users className="w-5 h-5" />, label: 'Mes élèves', id: 'students' },
  { icon: <CalendarCheck className="w-5 h-5" />, label: 'Présences', id: 'attendance' },
  { icon: <BookOpen className="w-5 h-5" />, label: 'Notes', id: 'grades' },
  { icon: <Truck className="w-5 h-5" />, label: 'Transport', id: 'transport' },
  { icon: <Calendar className="w-5 h-5" />, label: 'Événements', id: 'events' },
];

const sectionTitles: Record<Section, string> = {
  dashboard: 'Tableau de bord',
  students: 'Mes élèves',
  attendance: 'Présences & Absences',
  grades: 'Bulletin de notes',
  transport: 'Suivi transport en temps réel',
  events: 'Événements scolaires',
};

const eventTypeLabels: Record<string, { label: string; color: string }> = {
  general: { label: 'Général', color: 'bg-blue-100 text-blue-700' },
  holiday: { label: 'Vacances', color: 'bg-emerald-100 text-emerald-700' },
  meeting: { label: 'Réunion', color: 'bg-purple-100 text-purple-700' },
  exam: { label: 'Examen', color: 'bg-red-100 text-red-700' },
  activity: { label: 'Activité', color: 'bg-amber-100 text-amber-700' },
};

export default function ParentDashboard() {
  const { user } = useAuth();
  const [section, setSection] = useState<Section>('dashboard');
  const [students, setStudents] = useState<Student[]>([]);
  const [, setClasses] = useState<Class[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [, setHomework] = useState<Homework[]>([]);
  const [notifications, setNotifications] = useState<TransportNotification[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [attFilterStudent, setAttFilterStudent] = useState('all');
  const [attFilterStatus, setAttFilterStatus] = useState('all');
  const [gradeFilterStudent, setGradeFilterStudent] = useState('all');
  const [gradeFilterSubject, setGradeFilterSubject] = useState('all');
  const [eventFilterType, setEventFilterType] = useState('all');

  // Transport tracking
  const [trackingStudent, setTrackingStudent] = useState<string | null>(null);

  useEffect(() => { loadData(); }, [user]);

  async function loadData() {
    if (!user) return;
    setLoading(true);
    const [studentsRes, classesRes, eventsRes] = await Promise.all([
      supabase.from('students').select('*, classes(*)').eq('parent_id', user.id),
      supabase.from('classes').select('*'),
      supabase.from('events').select('*').order('event_date', { ascending: true }),
    ]);
    const studentList = studentsRes.data ?? [];
    setStudents(studentList);
    setClasses(classesRes.data ?? []);
    setEvents(eventsRes.data ?? []);

    if (studentList.length > 0) {
      const ids = studentList.map(s => s.id);
      const [attRes, gradesRes, notifRes, hwRes] = await Promise.all([
        supabase.from('attendance').select('*, students(full_name)').in('student_id', ids).order('date', { ascending: false }).limit(100),
        supabase.from('grades').select('*, students(full_name), subjects(name, coefficient)').in('student_id', ids).order('date', { ascending: false }),
        supabase.from('transport_notifications').select('*, students(full_name)').in('student_id', ids).order('sent_at', { ascending: false }),
        supabase.from('homework').select('*, subjects(name), classes(name)').order('due_date', { ascending: true }),
      ]);
      setAttendance(attRes.data ?? []);
      setGrades(gradesRes.data ?? []);
      setNotifications(notifRes.data ?? []);
      setHomework(hwRes.data ?? []);
    }
    setLoading(false);
  }

  async function markNotifRead(id: string) {
    await supabase.from('transport_notifications').update({ is_read: true }).eq('id', id);
    setNotifications(n => n.map(x => x.id === id ? { ...x, is_read: true } : x));
  }

  const absentCount = attendance.filter(a => a.status === 'absent').length;
  const lateCount = attendance.filter(a => a.status === 'late').length;
  const avgGrade = grades.length > 0 ? (grades.reduce((s, g) => s + (g.value / g.max_value) * 20, 0) / grades.length).toFixed(1) : '-';
  const unreadNotifs = notifications.filter(n => !n.is_read).length;

  // Filtered data
  const filteredAttendance = attendance.filter(a => {
    if (attFilterStudent !== 'all' && a.student_id !== attFilterStudent) return false;
    if (attFilterStatus !== 'all' && a.status !== attFilterStatus) return false;
    return true;
  });

  const filteredGrades = grades.filter(g => {
    if (gradeFilterStudent !== 'all' && g.student_id !== gradeFilterStudent) return false;
    if (gradeFilterSubject !== 'all' && g.subject_id !== gradeFilterSubject) return false;
    return true;
  });

  const filteredEvents = events.filter(e => eventFilterType === 'all' || e.type === eventFilterType);

  const subjectOptions = [...new Set(grades.map(g => ({ id: g.subject_id, name: (g as any).subjects?.name })))];

  if (loading) {
    return (
      <Layout nav={nav} activeSection={section} onSectionChange={s => setSection(s as Section)} sectionTitle={sectionTitles[section]}>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout nav={nav} activeSection={section} onSectionChange={s => setSection(s as Section)} sectionTitle={sectionTitles[section]}>
      {section === 'dashboard' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
            <StatCard title="Élèves inscrits" value={students.length} icon={<Users className="w-6 h-6 text-white" />} color="bg-emerald-500" />
            <StatCard title="Absences" value={absentCount} icon={<CalendarCheck className="w-6 h-6 text-white" />} color="bg-red-500" sub="Ce trimestre" />
            <StatCard title="Moyenne générale" value={avgGrade + '/20'} icon={<BookOpen className="w-6 h-6 text-white" />} color="bg-blue-500" />
            <StatCard title="Alertes transport" value={unreadNotifs} icon={<Truck className="w-6 h-6 text-white" />} color="bg-amber-500" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h3 className="text-slate-800 font-semibold mb-4">Présences récentes</h3>
              {attendance.length === 0 ? <p className="text-slate-400 text-sm">Aucune donnée disponible</p> : (
                <div className="space-y-2">
                  {attendance.slice(0, 5).map(a => (
                    <div key={a.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                      <div>
                        <p className="text-sm font-medium text-slate-700">{(a as any).students?.full_name}</p>
                        <p className="text-xs text-slate-400">{new Date(a.date).toLocaleDateString('fr-FR')}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        a.status === 'present' ? 'bg-emerald-100 text-emerald-700' :
                        a.status === 'absent' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {a.status === 'present' ? 'Présent' : a.status === 'absent' ? 'Absent' : 'En retard'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h3 className="text-slate-800 font-semibold mb-4">Événements à venir</h3>
              {events.filter(e => new Date(e.event_date) >= new Date()).length === 0 ? (
                <p className="text-slate-400 text-sm">Aucun événement à venir</p>
              ) : (
                <div className="space-y-2">
                  {events.filter(e => new Date(e.event_date) >= new Date()).slice(0, 5).map(ev => (
                    <div key={ev.id} className="flex items-start gap-3 py-2 border-b border-slate-50 last:border-0">
                      <div className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-700 truncate">{ev.title}</p>
                        <p className="text-xs text-slate-400">{new Date(ev.event_date).toLocaleDateString('fr-FR')}{ev.location ? ` — ${ev.location}` : ''}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${eventTypeLabels[ev.type].color}`}>
                        {eventTypeLabels[ev.type].label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'students' && (
        <div className="space-y-6">
          <p className="text-slate-500 text-sm">{students.length} élève(s) enregistré(s)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {students.map(student => (
              <div key={student.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-lg flex-shrink-0">
                    {student.full_name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-slate-800 truncate">{student.full_name}</h4>
                    <p className="text-sm text-slate-500">{(student as any).classes?.name ?? 'Classe non assignée'}</p>
                    {student.date_of_birth && <p className="text-xs text-slate-400 mt-0.5">Né le {new Date(student.date_of_birth).toLocaleDateString('fr-FR')}</p>}
                  </div>
                </div>
                {student.transport_address && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 bg-slate-50 rounded-xl p-2">
                    <Truck className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">{student.transport_address}</span>
                  </div>
                )}
                <button
                  onClick={() => { setSection('transport'); setTrackingStudent(student.id); }}
                  className="mt-3 w-full flex items-center justify-center gap-2 bg-amber-50 hover:bg-amber-100 text-amber-700 py-2 rounded-xl text-sm font-medium transition-colors"
                >
                  <MapPin className="w-4 h-4" /> Suivre le transport
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'attendance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 max-w-md">
            <div className="bg-emerald-50 rounded-xl p-3 text-center">
              <p className="text-xl sm:text-2xl font-bold text-emerald-700">{attendance.filter(a => a.status === 'present').length}</p>
              <p className="text-xs text-emerald-600">Présences</p>
            </div>
            <div className="bg-red-50 rounded-xl p-3 text-center">
              <p className="text-xl sm:text-2xl font-bold text-red-700">{absentCount}</p>
              <p className="text-xs text-red-600">Absences</p>
            </div>
            <div className="bg-amber-50 rounded-xl p-3 text-center">
              <p className="text-xl sm:text-2xl font-bold text-amber-700">{lateCount}</p>
              <p className="text-xs text-amber-600">Retards</p>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm">
              <Filter className="w-4 h-4" /> Filtrer :
            </div>
            <select value={attFilterStudent} onChange={e => setAttFilterStudent(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-emerald-500">
              <option value="all">Tous les élèves</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
            <select value={attFilterStatus} onChange={e => setAttFilterStatus(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-emerald-500">
              <option value="all">Tous les statuts</option>
              <option value="present">Présent</option>
              <option value="absent">Absent</option>
              <option value="late">En retard</option>
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full min-w-[500px]">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Élève</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Statut</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Motif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredAttendance.length === 0 ? (
                  <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-400 text-sm">Aucune donnée</td></tr>
                ) : filteredAttendance.map(a => (
                  <tr key={a.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-3 text-sm font-medium text-slate-700">{(a as any).students?.full_name}</td>
                    <td className="px-6 py-3 text-sm text-slate-500">{new Date(a.date).toLocaleDateString('fr-FR')}</td>
                    <td className="px-6 py-3">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        a.status === 'present' ? 'bg-emerald-100 text-emerald-700' :
                        a.status === 'absent' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {a.status === 'present' ? 'Présent' : a.status === 'absent' ? 'Absent' : 'En retard'}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-400">{a.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'grades' && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm">
              <Filter className="w-4 h-4" /> Filtrer :
            </div>
            <select value={gradeFilterStudent} onChange={e => setGradeFilterStudent(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-emerald-500">
              <option value="all">Tous les élèves</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
            <select value={gradeFilterSubject} onChange={e => setGradeFilterSubject(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-emerald-500">
              <option value="all">Toutes les matières</option>
              {subjectOptions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>

          {students.map(student => {
            const sg = filteredGrades.filter(g => g.student_id === student.id);
            if (gradeFilterStudent !== 'all' && gradeFilterStudent !== student.id) return null;
            const avg = sg.length > 0 ? (sg.reduce((s, g) => s + (g.value / g.max_value) * 20, 0) / sg.length).toFixed(1) : '-';
            return (
              <div key={student.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-50 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-800">{student.full_name}</h3>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 text-sm">Moyenne :</span>
                    <span className={`font-bold text-lg ${parseFloat(avg) >= 10 ? 'text-emerald-600' : 'text-red-600'}`}>{avg}/20</span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[500px]">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="text-left px-6 py-2 text-xs font-semibold text-slate-500 uppercase">Matière</th>
                        <th className="text-left px-6 py-2 text-xs font-semibold text-slate-500 uppercase">Type</th>
                        <th className="text-left px-6 py-2 text-xs font-semibold text-slate-500 uppercase">Note</th>
                        <th className="text-left px-6 py-2 text-xs font-semibold text-slate-500 uppercase">Date</th>
                        <th className="text-left px-6 py-2 text-xs font-semibold text-slate-500 uppercase">Commentaire</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {sg.length === 0 ? (
                        <tr><td colSpan={5} className="px-6 py-6 text-center text-slate-400 text-sm">Aucune note</td></tr>
                      ) : sg.map(g => (
                        <tr key={g.id} className="hover:bg-slate-50/50">
                          <td className="px-6 py-3 text-sm font-medium text-slate-700">{(g as any).subjects?.name}</td>
                          <td className="px-6 py-3 text-sm text-slate-500 capitalize">{g.type}</td>
                          <td className="px-6 py-3">
                            <span className={`font-bold text-sm ${(g.value / g.max_value) >= 0.5 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {g.value}/{g.max_value}
                            </span>
                          </td>
                          <td className="px-6 py-3 text-sm text-slate-400">{new Date(g.date).toLocaleDateString('fr-FR')}</td>
                          <td className="px-6 py-3 text-sm text-slate-400">{g.comment ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {section === 'transport' && (
        <div className="space-y-6">
          {trackingStudent ? (
            (() => {
              const student = students.find(s => s.id === trackingStudent);
              if (!student) return null;
              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-slate-800">Suivi en temps réel — {student.full_name}</h3>
                    <button onClick={() => setTrackingStudent(null)}
                      className="text-sm text-slate-500 hover:text-slate-700">← Retour aux notifications</button>
                  </div>
                  <MapTracking studentName={student.full_name} homeAddress={student.transport_address ?? 'Non renseignée'} />
                </div>
              );
            })()
          ) : (
            <>
              <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-4">
                <Truck className="w-5 h-5 text-amber-600 flex-shrink-0" />
                <p className="text-sm text-amber-700">Cliquez sur "Suivre le transport" depuis la fiche d'un élève pour voir le bus en temps réel sur la carte.</p>
              </div>

              <div className="space-y-3">
                {notifications.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
                    <Truck className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                    <p className="text-slate-400">Aucune notification de transport</p>
                  </div>
                ) : notifications.map(n => (
                  <div key={n.id} className={`bg-white rounded-2xl border shadow-sm p-5 flex items-start gap-4 transition-all ${n.is_read ? 'border-slate-100 opacity-70' : 'border-amber-200 shadow-amber-100'}`}>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${n.is_read ? 'bg-slate-100' : 'bg-amber-100'}`}>
                      <Truck className={`w-5 h-5 ${n.is_read ? 'text-slate-400' : 'text-amber-600'}`} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-slate-800 text-sm">{n.message}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {(n as any).students?.full_name} — ETA: {n.eta_minutes} minutes — {new Date(n.sent_at).toLocaleString('fr-FR')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            onClick={() => { setTrackingStudent(n.student_id); }}
                            className="flex items-center gap-1 bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                          >
                            <MapPin className="w-3 h-3" /> Suivre
                          </button>
                          {!n.is_read && (
                            <button onClick={() => markNotifRead(n.id)}
                              className="flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                              Lu
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    {!n.is_read && <div className="w-2 h-2 rounded-full bg-amber-500 mt-1.5 flex-shrink-0" />}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {section === 'events' && (
        <div className="space-y-5">
          {/* Filter */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm">
              <Filter className="w-4 h-4" /> Filtrer :
            </div>
            <select value={eventFilterType} onChange={e => setEventFilterType(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-emerald-500">
              <option value="all">Tous les types</option>
              <option value="general">Général</option>
              <option value="holiday">Vacances</option>
              <option value="meeting">Réunion</option>
              <option value="exam">Examen</option>
              <option value="activity">Activité</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredEvents.length === 0 ? (
              <div className="col-span-full bg-white rounded-2xl border border-slate-100 p-12 text-center">
                <Calendar className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-400">Aucun événement</p>
              </div>
            ) : filteredEvents.map(ev => (
              <div key={ev.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-3">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${eventTypeLabels[ev.type].color}`}>
                    {eventTypeLabels[ev.type].label}
                  </span>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-slate-800">{new Date(ev.event_date).getDate()}</p>
                    <p className="text-xs text-slate-400">{new Date(ev.event_date).toLocaleDateString('fr-FR', { month: 'short' })}</p>
                  </div>
                </div>
                <h4 className="font-semibold text-slate-800">{ev.title}</h4>
                {ev.description && <p className="text-sm text-slate-500 mt-1">{ev.description}</p>}
                {ev.location && (
                  <div className="flex items-center gap-2 mt-3 text-xs text-slate-500">
                    <MapPin className="w-3.5 h-3.5" /> {ev.location}
                  </div>
                )}
                <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                  <Clock className="w-3.5 h-3.5" /> {new Date(ev.event_date).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric' })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Layout>
  );
}
