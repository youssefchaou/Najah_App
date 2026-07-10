import { useState, useEffect } from 'react';
import { DollarSign, TrendingUp, TrendingDown, Users, Plus, X, BookOpen, Truck, FileText, Paperclip, Download, Filter, Calendar, UserPlus } from 'lucide-react';
import Layout from '../../components/Layout';
import StatCard from '../../components/StatCard';
import { useAuth } from '../../contexts/AuthContext';
import { supabase, FinancialTransaction, Profile, Class, Subject, Quote, SchoolEvent, Attachment } from '../../lib/supabase';

type Section = 'dashboard' | 'accounting' | 'teachers' | 'classes' | 'transport' | 'students' | 'quotes' | 'events';

const nav = [
  { icon: <DollarSign className="w-5 h-5" />, label: 'Tableau de bord', id: 'dashboard' },
  { icon: <DollarSign className="w-5 h-5" />, label: 'Comptabilité', id: 'accounting' },
  { icon: <FileText className="w-5 h-5" />, label: 'Devis', id: 'quotes' },
  { icon: <Users className="w-5 h-5" />, label: 'Enseignants', id: 'teachers' },
  { icon: <BookOpen className="w-5 h-5" />, label: 'Classes & Matières', id: 'classes' },
  { icon: <Users className="w-5 h-5" />, label: 'Élèves', id: 'students' },
  { icon: <Calendar className="w-5 h-5" />, label: 'Événements', id: 'events' },
  { icon: <Truck className="w-5 h-5" />, label: 'Transport', id: 'transport' },
];

const sectionTitles: Record<Section, string> = {
  dashboard: 'Tableau de bord',
  accounting: 'Comptabilité',
  quotes: 'Gestion des devis',
  teachers: 'Gestion des enseignants',
  classes: 'Classes & Matières',
  students: 'Gestion des élèves',
  events: 'Événements scolaires',
  transport: 'Notifications transport',
};

const expenseCategories = ['Salaires', 'Fournitures', 'Maintenance', 'Services', 'Transport', 'Autre'];
const revenueCategories = ['Scolarité', 'Subvention', 'Activités', 'Cantine', 'Transport', 'Autre'];
const quoteStatusLabels: Record<string, { label: string; color: string }> = {
  draft: { label: 'Brouillon', color: 'bg-slate-100 text-slate-700' },
  sent: { label: 'Envoyé', color: 'bg-blue-100 text-blue-700' },
  accepted: { label: 'Accepté', color: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Refusé', color: 'bg-red-100 text-red-700' },
  expired: { label: 'Expiré', color: 'bg-amber-100 text-amber-700' },
};
const eventTypeLabels: Record<string, { label: string; color: string }> = {
  general: { label: 'Général', color: 'bg-blue-100 text-blue-700' },
  holiday: { label: 'Vacances', color: 'bg-emerald-100 text-emerald-700' },
  meeting: { label: 'Réunion', color: 'bg-purple-100 text-purple-700' },
  exam: { label: 'Examen', color: 'bg-red-100 text-red-700' },
  activity: { label: 'Activité', color: 'bg-amber-100 text-amber-700' },
};

function fmtMAD(n: number) {
  return new Intl.NumberFormat('fr-MA', { style: 'currency', currency: 'MAD', minimumFractionDigits: 0 }).format(n);
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const [section, setSection] = useState<Section>('dashboard');
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [teachers, setTeachers] = useState<Profile[]>([]);
  const [parents, setParents] = useState<Profile[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [txAttachments, setTxAttachments] = useState<Record<string, Attachment[]>>({});
  const [loading, setLoading] = useState(true);

  // Transaction form
  const [showTxForm, setShowTxForm] = useState(false);
  const [txForm, setTxForm] = useState({ type: 'expense' as 'revenue' | 'expense', category: '', amount: '', description: '', date: new Date().toISOString().split('T')[0] });
  const [txFiles, setTxFiles] = useState<File[]>([]);

  // Class form
  const [showClassForm, setShowClassForm] = useState(false);
  const [classForm, setClassForm] = useState({ name: '', level: '', academic_year: '2024-2025' });

  // Subject form
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [subjectForm, setSubjectForm] = useState({ name: '', class_id: '', teacher_id: '', coefficient: '1' });

  // Transport form
  const [showTransportForm, setShowTransportForm] = useState(false);
  const [transportForm, setTransportForm] = useState({ student_id: '', message: '', eta_minutes: '10' });

  // Student form
  const [showStudentForm, setShowStudentForm] = useState(false);
  const [studentForm, setStudentForm] = useState({ full_name: '', date_of_birth: '', class_id: '', parent_id: '', transport_address: '' });

  // Teacher form
  const [showTeacherForm, setShowTeacherForm] = useState(false);
  const [teacherForm, setTeacherForm] = useState({ email: '', password: '', fullName: '', phone: '' });
  const [teacherError, setTeacherError] = useState('');

  // Quote form
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [quoteForm, setQuoteForm] = useState({ parent_id: '', student_id: '', title: '', description: '', amount: '', due_date: '' });
  const [quoteFiles, setQuoteFiles] = useState<File[]>([]);

  // Event form
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({ title: '', description: '', event_date: '', location: '', type: 'general' });

  // Filters
  const [txFilterType, setTxFilterType] = useState('all');
  const [txFilterCategory, setTxFilterCategory] = useState('all');
  const [studentFilterClass, setStudentFilterClass] = useState('all');
  const [quoteFilterStatus, setQuoteFilterStatus] = useState('all');
  const [eventFilterType, setEventFilterType] = useState('all');

  const [saving, setSaving] = useState(false);

  useEffect(() => { loadData(); }, [user]);

  async function loadData() {
    if (!user) return;
    setLoading(true);
    const [txRes, teachersRes, parentsRes, classesRes, subjectsRes, studentsRes, quotesRes, eventsRes] = await Promise.all([
      supabase.from('financial_transactions').select('*').order('date', { ascending: false }),
      supabase.from('profiles').select('*').eq('role', 'teacher'),
      supabase.from('profiles').select('*').eq('role', 'parent'),
      supabase.from('classes').select('*'),
      supabase.from('subjects').select('*, classes(name), profiles(full_name)').order('name'),
      supabase.from('students').select('*, classes(name), profiles(full_name)'),
      supabase.from('quotes').select('*, profiles(full_name), students(full_name)').order('created_at', { ascending: false }),
      supabase.from('events').select('*').order('event_date', { ascending: true }),
    ]);
    setTransactions(txRes.data ?? []);
    setTeachers(teachersRes.data ?? []);
    setParents(parentsRes.data ?? []);
    setClasses(classesRes.data ?? []);
    setSubjects(subjectsRes.data ?? []);
    setStudents(studentsRes.data ?? []);
    setQuotes(quotesRes.data ?? []);
    setEvents(eventsRes.data ?? []);

    // Load financial attachments
    const txIds = (txRes.data ?? []).map(t => t.id);
    if (txIds.length > 0) {
      const { data: atts } = await supabase.from('attachments').select('*').eq('entity_type', 'financial').in('entity_id', txIds);
      const attMap: Record<string, Attachment[]> = {};
      (atts ?? []).forEach(a => {
        if (!attMap[a.entity_id]) attMap[a.entity_id] = [];
        attMap[a.entity_id].push(a);
      });
      setTxAttachments(attMap);
    }
    setLoading(false);
  }

  const totalRevenue = transactions.filter(t => t.type === 'revenue').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const balance = totalRevenue - totalExpense;

  async function saveTransaction() {
    if (!user || !txForm.amount || !txForm.category) return;
    setSaving(true);
    const { data: tx } = await supabase.from('financial_transactions').insert({
      type: txForm.type, category: txForm.category, amount: parseFloat(txForm.amount),
      description: txForm.description || null, date: txForm.date, created_by: user.id,
    }).select().single();
    if (tx && txFiles.length > 0) {
      for (const file of txFiles) {
        const filePath = `${user.id}/${tx.id}/${Date.now()}_${file.name}`;
        await supabase.storage.from('financial-docs').upload(filePath, file);
        await supabase.from('attachments').insert({
          entity_type: 'financial', entity_id: tx.id, file_name: file.name, file_path: filePath,
          file_size: file.size, mime_type: file.type, uploaded_by: user.id,
        });
      }
    }
    setTxForm({ type: 'expense', category: '', amount: '', description: '', date: new Date().toISOString().split('T')[0] });
    setTxFiles([]);
    setShowTxForm(false);
    setSaving(false);
    loadData();
  }

  async function saveClass() {
    if (!classForm.name.trim()) return;
    setSaving(true);
    await supabase.from('classes').insert(classForm);
    setClassForm({ name: '', level: '', academic_year: '2024-2025' });
    setShowClassForm(false);
    setSaving(false);
    loadData();
  }

  async function saveSubject() {
    if (!subjectForm.name.trim() || !subjectForm.class_id) return;
    setSaving(true);
    await supabase.from('subjects').insert({
      name: subjectForm.name, class_id: subjectForm.class_id,
      teacher_id: subjectForm.teacher_id || null, coefficient: parseInt(subjectForm.coefficient),
    });
    setSubjectForm({ name: '', class_id: '', teacher_id: '', coefficient: '1' });
    setShowSubjectForm(false);
    setSaving(false);
    loadData();
  }

  async function sendTransportNotification() {
    if (!transportForm.student_id || !transportForm.message.trim()) return;
    setSaving(true);
    await supabase.from('transport_notifications').insert({
      student_id: transportForm.student_id, message: transportForm.message,
      eta_minutes: parseInt(transportForm.eta_minutes),
    });
    setTransportForm({ student_id: '', message: '', eta_minutes: '10' });
    setShowTransportForm(false);
    setSaving(false);
  }

  async function saveStudent() {
    if (!studentForm.full_name.trim() || !studentForm.parent_id) return;
    setSaving(true);
    await supabase.from('students').insert({
      full_name: studentForm.full_name,
      date_of_birth: studentForm.date_of_birth || null,
      class_id: studentForm.class_id || null,
      parent_id: studentForm.parent_id,
      transport_address: studentForm.transport_address || null,
    });
    setStudentForm({ full_name: '', date_of_birth: '', class_id: '', parent_id: '', transport_address: '' });
    setShowStudentForm(false);
    setSaving(false);
    loadData();
  }

  async function saveTeacher() {
    if (!teacherForm.email || !teacherForm.password || !teacherForm.fullName) return;
    setSaving(true);
    setTeacherError('');
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch(`${supabaseUrl}/functions/v1/create-teacher`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
      body: JSON.stringify(teacherForm),
    });
    const result = await response.json();
    if (!response.ok || result.error) {
      setTeacherError(result.error || 'Erreur lors de la création');
    } else {
      setTeacherForm({ email: '', password: '', fullName: '', phone: '' });
      setShowTeacherForm(false);
      loadData();
    }
    setSaving(false);
  }

  async function saveQuote() {
    if (!user || !quoteForm.title.trim() || !quoteForm.amount || !quoteForm.parent_id) return;
    setSaving(true);
    const quoteNum = `DEV-${Date.now().toString().slice(-6)}`;
    const { data: quote } = await supabase.from('quotes').insert({
      quote_number: quoteNum,
      parent_id: quoteForm.parent_id,
      student_id: quoteForm.student_id || null,
      title: quoteForm.title,
      description: quoteForm.description || null,
      amount: parseFloat(quoteForm.amount),
      due_date: quoteForm.due_date || null,
      status: 'sent',
      created_by: user.id,
    }).select().single();
    if (quote && quoteFiles.length > 0) {
      for (const file of quoteFiles) {
        const filePath = `${user.id}/${quote.id}/${Date.now()}_${file.name}`;
        await supabase.storage.from('quote-docs').upload(filePath, file);
        await supabase.from('attachments').insert({
          entity_type: 'quote', entity_id: quote.id, file_name: file.name, file_path: filePath,
          file_size: file.size, mime_type: file.type, uploaded_by: user.id,
        });
      }
    }
    setQuoteForm({ parent_id: '', student_id: '', title: '', description: '', amount: '', due_date: '' });
    setQuoteFiles([]);
    setShowQuoteForm(false);
    setSaving(false);
    loadData();
  }

  async function saveEvent() {
    if (!user || !eventForm.title.trim() || !eventForm.event_date) return;
    setSaving(true);
    await supabase.from('events').insert({
      title: eventForm.title, description: eventForm.description || null,
      event_date: eventForm.event_date, location: eventForm.location || null,
      type: eventForm.type, created_by: user.id,
    });
    setEventForm({ title: '', description: '', event_date: '', location: '', type: 'general' });
    setShowEventForm(false);
    setSaving(false);
    loadData();
  }

  async function downloadAttachment(att: Attachment, bucket: string) {
    const { data } = await supabase.storage.from(bucket).createSignedUrl(att.file_path, 3600);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank');
  }

  async function updateQuoteStatus(id: string, status: string) {
    await supabase.from('quotes').update({ status }).eq('id', id);
    loadData();
  }

  async function deleteEvent(id: string) {
    await supabase.from('events').delete().eq('id', id);
    loadData();
  }

  // Filtered data
  const filteredTx = transactions.filter(t => {
    if (txFilterType !== 'all' && t.type !== txFilterType) return false;
    if (txFilterCategory !== 'all' && t.category !== txFilterCategory) return false;
    return true;
  });
  const filteredStudents = students.filter(s => studentFilterClass === 'all' || s.class_id === studentFilterClass);
  const filteredQuotes = quotes.filter(q => quoteFilterStatus === 'all' || q.status === quoteFilterStatus);
  const filteredEvents = events.filter(e => eventFilterType === 'all' || e.type === eventFilterType);

  if (loading) {
    return (
      <Layout nav={nav} activeSection={section} onSectionChange={s => setSection(s as Section)} sectionTitle={sectionTitles[section]}>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout nav={nav} activeSection={section} onSectionChange={s => setSection(s as Section)} sectionTitle={sectionTitles[section]}>
      {section === 'dashboard' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
            <StatCard title="Total revenus" value={fmtMAD(totalRevenue)} icon={<TrendingUp className="w-6 h-6 text-white" />} color="bg-emerald-500" />
            <StatCard title="Total dépenses" value={fmtMAD(totalExpense)} icon={<TrendingDown className="w-6 h-6 text-white" />} color="bg-red-500" />
            <StatCard title="Solde" value={fmtMAD(balance)} icon={<DollarSign className="w-6 h-6 text-white" />} color={balance >= 0 ? 'bg-blue-500' : 'bg-red-600'} />
            <StatCard title="Enseignants" value={teachers.length} icon={<Users className="w-6 h-6 text-white" />} color="bg-orange-500" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-semibold text-slate-800 mb-4">Dernières transactions</h3>
              {transactions.length === 0 ? <p className="text-slate-400 text-sm">Aucune transaction</p> : (
                <div className="space-y-2">
                  {transactions.slice(0, 6).map(t => (
                    <div key={t.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                      <div>
                        <p className="text-sm font-medium text-slate-700">{t.description || t.category}</p>
                        <p className="text-xs text-slate-400">{t.category} — {new Date(t.date).toLocaleDateString('fr-FR')}</p>
                      </div>
                      <span className={`font-semibold text-sm ${t.type === 'revenue' ? 'text-emerald-600' : 'text-red-600'}`}>
                        {t.type === 'revenue' ? '+' : '-'}{fmtMAD(t.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-semibold text-slate-800 mb-4">Statistiques</h3>
              <div className="space-y-3">
                <div className="flex justify-between items-center py-2 border-b border-slate-50"><span className="text-sm text-slate-600">Classes</span><span className="font-semibold text-slate-800">{classes.length}</span></div>
                <div className="flex justify-between items-center py-2 border-b border-slate-50"><span className="text-sm text-slate-600">Matières</span><span className="font-semibold text-slate-800">{subjects.length}</span></div>
                <div className="flex justify-between items-center py-2 border-b border-slate-50"><span className="text-sm text-slate-600">Élèves</span><span className="font-semibold text-slate-800">{students.length}</span></div>
                <div className="flex justify-between items-center py-2 border-b border-slate-50"><span className="text-sm text-slate-600">Devis envoyés</span><span className="font-semibold text-slate-800">{quotes.length}</span></div>
                <div className="flex justify-between items-center py-2"><span className="text-sm text-slate-600">Événements</span><span className="font-semibold text-slate-800">{events.length}</span></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'accounting' && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100">
              <p className="text-emerald-600 text-xs font-medium uppercase tracking-wider mb-1">Revenus</p>
              <p className="text-lg sm:text-2xl font-bold text-emerald-700">{fmtMAD(totalRevenue)}</p>
            </div>
            <div className="bg-red-50 rounded-2xl p-4 border border-red-100">
              <p className="text-red-600 text-xs font-medium uppercase tracking-wider mb-1">Dépenses</p>
              <p className="text-lg sm:text-2xl font-bold text-red-700">{fmtMAD(totalExpense)}</p>
            </div>
            <div className={`rounded-2xl p-4 border ${balance >= 0 ? 'bg-blue-50 border-blue-100' : 'bg-red-50 border-red-100'}`}>
              <p className={`text-xs font-medium uppercase tracking-wider mb-1 ${balance >= 0 ? 'text-blue-600' : 'text-red-600'}`}>Solde</p>
              <p className={`text-lg sm:text-2xl font-bold ${balance >= 0 ? 'text-blue-700' : 'text-red-700'}`}>{fmtMAD(balance)}</p>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3">
            <button onClick={() => { setTxForm(f => ({ ...f, type: 'revenue' })); setShowTxForm(true); }}
              className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Revenu
            </button>
            <button onClick={() => { setTxForm(f => ({ ...f, type: 'expense' })); setShowTxForm(true); }}
              className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Dépense
            </button>
          </div>

          {showTxForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Nouvelle {txForm.type === 'revenue' ? 'entrée de revenus' : 'dépense'}</h3>
                <button onClick={() => { setShowTxForm(false); setTxFiles([]); }}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="flex gap-3 mb-4">
                {(['revenue', 'expense'] as const).map(t => (
                  <button key={t} onClick={() => setTxForm(f => ({ ...f, type: t }))}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${
                      txForm.type === t
                        ? t === 'revenue' ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-red-500 text-white border-red-500'
                        : 'border-slate-200 text-slate-500 hover:border-slate-300'
                    }`}>
                    {t === 'revenue' ? 'Revenu' : 'Dépense'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Catégorie *</label>
                  <select value={txForm.category} onChange={e => setTxForm(f => ({ ...f, category: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500">
                    <option value="">Sélectionner...</option>
                    {(txForm.type === 'revenue' ? revenueCategories : expenseCategories).map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Montant (MAD) *</label>
                  <input type="number" min="0" step="0.01" value={txForm.amount} onChange={e => setTxForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="0" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Date</label>
                  <input type="date" value={txForm.date} onChange={e => setTxForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Description</label>
                  <input value={txForm.description} onChange={e => setTxForm(f => ({ ...f, description: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="Optionnel..." />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Documents (factures, reçus, devis)</label>
                  <div className="border-2 border-dashed border-slate-200 rounded-xl p-4">
                    <input type="file" multiple accept="image/*,application/pdf" onChange={e => setTxFiles(Array.from(e.target.files ?? []))}
                      className="w-full text-sm text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100" />
                    {txFiles.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {txFiles.map((f, i) => (
                          <span key={i} className="flex items-center gap-1.5 bg-orange-50 text-orange-700 px-2.5 py-1 rounded-lg text-xs">
                            <Paperclip className="w-3 h-3" /> {f.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => { setShowTxForm(false); setTxFiles([]); }} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={saveTransaction} disabled={saving}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm"><Filter className="w-4 h-4" /> Filtrer :</div>
            <select value={txFilterType} onChange={e => setTxFilterType(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-orange-500">
              <option value="all">Tous les types</option>
              <option value="revenue">Revenus</option>
              <option value="expense">Dépenses</option>
            </select>
            <select value={txFilterCategory} onChange={e => setTxFilterCategory(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-orange-500">
              <option value="all">Toutes les catégories</option>
              {[...revenueCategories, ...expenseCategories].filter((v, i, a) => a.indexOf(v) === i).map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Type</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Catégorie</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Description</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Date</th>
                  <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Montant</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Fichiers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredTx.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400 text-sm">Aucune transaction</td></tr>
                ) : filteredTx.map(t => {
                  const atts = txAttachments[t.id] ?? [];
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/50">
                      <td className="px-6 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${t.type === 'revenue' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                          {t.type === 'revenue' ? 'Revenu' : 'Dépense'}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-sm text-slate-700">{t.category}</td>
                      <td className="px-6 py-3 text-sm text-slate-500">{t.description ?? '—'}</td>
                      <td className="px-6 py-3 text-sm text-slate-400">{new Date(t.date).toLocaleDateString('fr-FR')}</td>
                      <td className={`px-6 py-3 text-right font-semibold text-sm ${t.type === 'revenue' ? 'text-emerald-600' : 'text-red-600'}`}>
                        {t.type === 'revenue' ? '+' : '-'}{fmtMAD(t.amount)}
                      </td>
                      <td className="px-6 py-3">
                        {atts.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {atts.map(a => (
                              <button key={a.id} onClick={() => downloadAttachment(a, 'financial-docs')}
                                className="flex items-center gap-1 bg-orange-50 text-orange-700 px-2 py-1 rounded-lg text-xs hover:bg-orange-100 transition-colors">
                                <Download className="w-3 h-3" /> {a.file_name.length > 12 ? a.file_name.substring(0, 9) + '...' : a.file_name}
                              </button>
                            ))}
                          </div>
                        ) : <span className="text-slate-300 text-xs">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'quotes' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <button onClick={() => setShowQuoteForm(true)}
              className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Nouveau devis
            </button>
          </div>

          {showQuoteForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Nouveau devis</h3>
                <button onClick={() => { setShowQuoteForm(false); setQuoteFiles([]); }}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Parent *</label>
                  <select value={quoteForm.parent_id} onChange={e => setQuoteForm(f => ({ ...f, parent_id: e.target.value, student_id: '' }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500">
                    <option value="">Sélectionner...</option>
                    {parents.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Élève</label>
                  <select value={quoteForm.student_id} onChange={e => setQuoteForm(f => ({ ...f, student_id: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500">
                    <option value="">Sélectionner...</option>
                    {students.filter(s => s.parent_id === quoteForm.parent_id).map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Titre *</label>
                  <input value={quoteForm.title} onChange={e => setQuoteForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="ex: Frais de scolarité T2" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Montant (MAD) *</label>
                  <input type="number" min="0" step="0.01" value={quoteForm.amount} onChange={e => setQuoteForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="0" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Date d'échéance</label>
                  <input type="date" value={quoteForm.due_date} onChange={e => setQuoteForm(f => ({ ...f, due_date: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Description</label>
                  <textarea value={quoteForm.description} onChange={e => setQuoteForm(f => ({ ...f, description: e.target.value }))}
                    rows={2} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 resize-none" placeholder="Détails du devis..." />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Documents (devis PDF, etc.)</label>
                  <div className="border-2 border-dashed border-slate-200 rounded-xl p-4">
                    <input type="file" multiple accept="image/*,application/pdf" onChange={e => setQuoteFiles(Array.from(e.target.files ?? []))}
                      className="w-full text-sm text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100" />
                    {quoteFiles.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {quoteFiles.map((f, i) => (
                          <span key={i} className="flex items-center gap-1.5 bg-orange-50 text-orange-700 px-2.5 py-1 rounded-lg text-xs">
                            <Paperclip className="w-3 h-3" /> {f.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => { setShowQuoteForm(false); setQuoteFiles([]); }} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={saveQuote} disabled={saving}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Enregistrement...' : 'Envoyer le devis'}
                </button>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm"><Filter className="w-4 h-4" /> Filtrer :</div>
            <select value={quoteFilterStatus} onChange={e => setQuoteFilterStatus(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-orange-500">
              <option value="all">Tous les statuts</option>
              <option value="draft">Brouillon</option>
              <option value="sent">Envoyé</option>
              <option value="accepted">Accepté</option>
              <option value="rejected">Refusé</option>
              <option value="expired">Expiré</option>
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">N° Devis</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Parent</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Élève</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Titre</th>
                  <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Montant</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Statut</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredQuotes.length === 0 ? (
                  <tr><td colSpan={7} className="px-6 py-8 text-center text-slate-400 text-sm">Aucun devis</td></tr>
                ) : filteredQuotes.map(q => (
                  <tr key={q.id} className="hover:bg-slate-50/50">
                    <td className="px-6 py-3 text-sm font-mono text-slate-600">{q.quote_number}</td>
                    <td className="px-6 py-3 text-sm font-medium text-slate-700">{(q as any).profiles?.full_name ?? '—'}</td>
                    <td className="px-6 py-3 text-sm text-slate-500">{(q as any).students?.full_name ?? '—'}</td>
                    <td className="px-6 py-3 text-sm text-slate-600">{q.title}</td>
                    <td className="px-6 py-3 text-right font-semibold text-sm text-slate-700">{fmtMAD(q.amount)}</td>
                    <td className="px-6 py-3">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${quoteStatusLabels[q.status].color}`}>
                        {quoteStatusLabels[q.status].label}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <select value={q.status} onChange={e => updateQuoteStatus(q.id, e.target.value)}
                        className="border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-orange-500">
                        <option value="draft">Brouillon</option>
                        <option value="sent">Envoyé</option>
                        <option value="accepted">Accepté</option>
                        <option value="rejected">Refusé</option>
                        <option value="expired">Expiré</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'teachers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-slate-500 text-sm">{teachers.length} enseignant(s)</p>
            <button onClick={() => setShowTeacherForm(true)}
              className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <UserPlus className="w-4 h-4" /> Nouvel enseignant
            </button>
          </div>

          {showTeacherForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Créer un nouvel enseignant</h3>
                <button onClick={() => { setShowTeacherForm(false); setTeacherError(''); }}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Nom complet *</label>
                  <input value={teacherForm.fullName} onChange={e => setTeacherForm(f => ({ ...f, fullName: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="Prénom Nom" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Email *</label>
                  <input type="email" value={teacherForm.email} onChange={e => setTeacherForm(f => ({ ...f, email: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="email@exemple.com" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Mot de passe *</label>
                  <input type="password" value={teacherForm.password} onChange={e => setTeacherForm(f => ({ ...f, password: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="••••••••" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Téléphone</label>
                  <input value={teacherForm.phone} onChange={e => setTeacherForm(f => ({ ...f, phone: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="06 12 34 56 78" />
                </div>
              </div>
              {teacherError && <div className="mt-3 bg-red-50 border border-red-200 rounded-xl p-3 text-red-600 text-sm">{teacherError}</div>}
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => { setShowTeacherForm(false); setTeacherError(''); }} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={saveTeacher} disabled={saving}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Création...' : 'Créer le compte'}
                </button>
              </div>
            </div>
          )}

          {teachers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
              <Users className="w-12 h-12 text-slate-200 mx-auto mb-3" />
              <p className="text-slate-400">Aucun enseignant inscrit</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {teachers.map(teacher => {
                const teacherSubjects = subjects.filter(s => s.teacher_id === teacher.id);
                return (
                  <div key={teacher.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-md transition-shadow">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-orange-100 flex items-center justify-center text-orange-700 font-bold text-lg flex-shrink-0">
                        {teacher.full_name.charAt(0)}
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-slate-800">{teacher.full_name}</h4>
                        <p className="text-xs text-slate-400 mt-0.5">Enseignant</p>
                        {teacher.phone && <p className="text-xs text-slate-500 mt-1">{teacher.phone}</p>}
                        {teacherSubjects.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {teacherSubjects.map(s => (
                              <span key={s.id} className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-lg font-medium">{s.name}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'students' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-slate-500 text-sm">{students.length} élève(s)</p>
            <button onClick={() => setShowStudentForm(true)}
              className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Ajouter un élève
            </button>
          </div>

          {showStudentForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Nouvel élève</h3>
                <button onClick={() => setShowStudentForm(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Nom complet *</label>
                  <input value={studentForm.full_name} onChange={e => setStudentForm(f => ({ ...f, full_name: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="Prénom Nom" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Date de naissance</label>
                  <input type="date" value={studentForm.date_of_birth} onChange={e => setStudentForm(f => ({ ...f, date_of_birth: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Classe</label>
                  <select value={studentForm.class_id} onChange={e => setStudentForm(f => ({ ...f, class_id: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500">
                    <option value="">Sélectionner...</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Parent *</label>
                  <select value={studentForm.parent_id} onChange={e => setStudentForm(f => ({ ...f, parent_id: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500">
                    <option value="">Sélectionner...</option>
                    {parents.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Adresse de transport</label>
                  <input value={studentForm.transport_address} onChange={e => setStudentForm(f => ({ ...f, transport_address: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="Adresse" />
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => setShowStudentForm(false)} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={saveStudent} disabled={saving}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </div>
          )}

          {/* Filter */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm"><Filter className="w-4 h-4" /> Filtrer :</div>
            <select value={studentFilterClass} onChange={e => setStudentFilterClass(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-orange-500">
              <option value="all">Toutes les classes</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Nom</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Classe</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Parent</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Date de naissance</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Transport</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredStudents.length === 0 ? (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-400 text-sm">Aucun élève</td></tr>
                ) : filteredStudents.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50/50">
                    <td className="px-6 py-3 text-sm font-medium text-slate-700">{s.full_name}</td>
                    <td className="px-6 py-3 text-sm text-slate-500">{(s as any).classes?.name ?? '—'}</td>
                    <td className="px-6 py-3 text-sm text-slate-500">{(s as any).profiles?.full_name ?? '—'}</td>
                    <td className="px-6 py-3 text-sm text-slate-400">{s.date_of_birth ? new Date(s.date_of_birth).toLocaleDateString('fr-FR') : '—'}</td>
                    <td className="px-6 py-3 text-sm text-slate-400 truncate max-w-[200px]">{s.transport_address ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'classes' && (
        <div className="space-y-8">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-700">Classes</h3>
              <button onClick={() => setShowClassForm(true)}
                className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-3 py-1.5 rounded-xl text-sm font-medium transition-colors">
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </div>
            {showClassForm && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 mb-4 shadow-sm">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Nom *</label>
                    <input value={classForm.name} onChange={e => setClassForm(f => ({ ...f, name: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="ex: 6ème A" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Niveau</label>
                    <input value={classForm.level} onChange={e => setClassForm(f => ({ ...f, level: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="ex: Collège" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Année scolaire</label>
                    <input value={classForm.academic_year} onChange={e => setClassForm(f => ({ ...f, academic_year: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" />
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button onClick={() => setShowClassForm(false)} className="px-3 py-1.5 text-sm text-slate-600">Annuler</button>
                  <button onClick={saveClass} disabled={saving} className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-medium disabled:opacity-50">{saving ? '...' : 'Enregistrer'}</button>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {classes.map(c => (
                <div key={c.id} className="bg-white rounded-xl border border-slate-100 p-4 shadow-sm">
                  <p className="font-semibold text-slate-800">{c.name}</p>
                  {c.level && <p className="text-xs text-slate-500 mt-0.5">{c.level}</p>}
                  <p className="text-xs text-slate-400 mt-0.5">{c.academic_year}</p>
                  <p className="text-xs text-slate-500 mt-1.5">{students.filter(s => s.class_id === c.id).length} élève(s)</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-700">Matières</h3>
              <button onClick={() => setShowSubjectForm(true)}
                className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded-xl text-sm font-medium transition-colors">
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </div>
            {showSubjectForm && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 mb-4 shadow-sm">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Nom *</label>
                    <input value={subjectForm.name} onChange={e => setSubjectForm(f => ({ ...f, name: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" placeholder="Mathématiques" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Classe *</label>
                    <select value={subjectForm.class_id} onChange={e => setSubjectForm(f => ({ ...f, class_id: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                      <option value="">Sélectionner...</option>
                      {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Enseignant</label>
                    <select value={subjectForm.teacher_id} onChange={e => setSubjectForm(f => ({ ...f, teacher_id: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                      <option value="">Sélectionner...</option>
                      {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Coefficient</label>
                    <input type="number" min="1" max="9" value={subjectForm.coefficient} onChange={e => setSubjectForm(f => ({ ...f, coefficient: e.target.value }))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button onClick={() => setShowSubjectForm(false)} className="px-3 py-1.5 text-sm text-slate-600">Annuler</button>
                  <button onClick={saveSubject} disabled={saving} className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium disabled:opacity-50">{saving ? '...' : 'Enregistrer'}</button>
                </div>
              </div>
            )}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto">
              <table className="w-full min-w-[500px]">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Matière</th>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Classe</th>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Enseignant</th>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Coeff.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {subjects.length === 0 ? (
                    <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-400 text-sm">Aucune matière</td></tr>
                  ) : subjects.map(s => (
                    <tr key={s.id} className="hover:bg-slate-50/50">
                      <td className="px-6 py-3 text-sm font-medium text-slate-700">{s.name}</td>
                      <td className="px-6 py-3 text-sm text-slate-500">{(s as any).classes?.name ?? '—'}</td>
                      <td className="px-6 py-3 text-sm text-slate-500">{(s as any).profiles?.full_name ?? '—'}</td>
                      <td className="px-6 py-3 text-sm text-slate-500">{s.coefficient}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {section === 'events' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <button onClick={() => setShowEventForm(true)}
              className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Nouvel événement
            </button>
          </div>

          {showEventForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Nouvel événement</h3>
                <button onClick={() => setShowEventForm(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Titre *</label>
                  <input value={eventForm.title} onChange={e => setEventForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="ex: Réunion parents" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Date *</label>
                  <input type="date" value={eventForm.event_date} onChange={e => setEventForm(f => ({ ...f, event_date: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Lieu</label>
                  <input value={eventForm.location} onChange={e => setEventForm(f => ({ ...f, location: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500" placeholder="Salle des fêtes..." />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Type</label>
                  <select value={eventForm.type} onChange={e => setEventForm(f => ({ ...f, type: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500">
                    <option value="general">Général</option>
                    <option value="holiday">Vacances</option>
                    <option value="meeting">Réunion</option>
                    <option value="exam">Examen</option>
                    <option value="activity">Activité</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Description</label>
                  <textarea value={eventForm.description} onChange={e => setEventForm(f => ({ ...f, description: e.target.value }))}
                    rows={2} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 resize-none" />
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => setShowEventForm(false)} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={saveEvent} disabled={saving}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </div>
          )}

          {/* Filter */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm"><Filter className="w-4 h-4" /> Filtrer :</div>
            <select value={eventFilterType} onChange={e => setEventFilterType(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-orange-500">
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
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${eventTypeLabels[ev.type].color}`}>{eventTypeLabels[ev.type].label}</span>
                  <button onClick={() => deleteEvent(ev.id)} className="text-red-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                </div>
                <h4 className="font-semibold text-slate-800">{ev.title}</h4>
                {ev.description && <p className="text-sm text-slate-500 mt-1">{ev.description}</p>}
                {ev.location && <div className="flex items-center gap-2 mt-3 text-xs text-slate-500"><BookOpen className="w-3.5 h-3.5" /> {ev.location}</div>}
                <div className="flex items-center gap-2 mt-2 text-xs text-slate-400"><Calendar className="w-3.5 h-3.5" /> {new Date(ev.event_date).toLocaleDateString('fr-FR')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'transport' && (
        <div className="space-y-5">
          <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-4">
            <Truck className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <p className="text-sm text-amber-700">Envoyez des notifications de transport aux parents pour les prévenir de l'arrivée du bus.</p>
          </div>

          <div className="flex justify-end">
            <button onClick={() => setShowTransportForm(true)}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Envoyer une notification
            </button>
          </div>

          {showTransportForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Nouvelle notification transport</h3>
                <button onClick={() => setShowTransportForm(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Élève *</label>
                  <select value={transportForm.student_id} onChange={e => setTransportForm(f => ({ ...f, student_id: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-amber-500">
                    <option value="">Sélectionner...</option>
                    {students.map(s => <option key={s.id} value={s.id}>{s.full_name} ({(s as any).classes?.name})</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">ETA (minutes)</label>
                  <input type="number" min="1" value={transportForm.eta_minutes} onChange={e => setTransportForm(f => ({ ...f, eta_minutes: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-amber-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Message *</label>
                  <input value={transportForm.message} onChange={e => setTransportForm(f => ({ ...f, message: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-amber-500" placeholder="Le bus scolaire est proche de votre domicile..." />
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => setShowTransportForm(false)} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={sendTransportNotification} disabled={saving}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Envoi...' : 'Envoyer'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
