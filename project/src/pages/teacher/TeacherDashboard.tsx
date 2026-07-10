import { useState, useEffect } from 'react';
import { BookOpen, ClipboardList, Award, Users, Plus, X, Paperclip, Download, Filter } from 'lucide-react';
import Layout from '../../components/Layout';
import StatCard from '../../components/StatCard';
import { useAuth } from '../../contexts/AuthContext';
import { supabase, Subject, Class, Homework, Grade, Student, Attachment } from '../../lib/supabase';

type Section = 'dashboard' | 'subjects' | 'homework' | 'grades';

const nav = [
  { icon: <BookOpen className="w-5 h-5" />, label: 'Tableau de bord', id: 'dashboard' },
  { icon: <BookOpen className="w-5 h-5" />, label: 'Mes matières', id: 'subjects' },
  { icon: <ClipboardList className="w-5 h-5" />, label: 'Devoirs', id: 'homework' },
  { icon: <Award className="w-5 h-5" />, label: 'Saisie des notes', id: 'grades' },
];

const sectionTitles: Record<Section, string> = {
  dashboard: 'Tableau de bord',
  subjects: 'Mes matières',
  homework: 'Gestion des devoirs',
  grades: 'Saisie des notes',
};

const gradeTypes = ['devoir', 'examen', 'controle', 'oral'] as const;

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [section, setSection] = useState<Section>('dashboard');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [homework, setHomework] = useState<Homework[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attachments, setAttachments] = useState<Record<string, Attachment[]>>({});
  const [loading, setLoading] = useState(true);

  // Homework form
  const [showHwForm, setShowHwForm] = useState(false);
  const [hwForm, setHwForm] = useState({ subject_id: '', class_id: '', title: '', description: '', due_date: '' });
  const [hwFiles, setHwFiles] = useState<File[]>([]);

  // Grade form
  const [showGradeForm, setShowGradeForm] = useState(false);
  const [gradeForm, setGradeForm] = useState({ student_id: '', subject_id: '', value: '', max_value: '20', date: new Date().toISOString().split('T')[0], type: 'devoir' as const, comment: '' });

  // Filters
  const [hwFilterSubject, setHwFilterSubject] = useState('all');
  const [hwFilterClass, setHwFilterClass] = useState('all');
  const [gradeFilterStudent, setGradeFilterStudent] = useState('all');
  const [gradeFilterSubject, setGradeFilterSubject] = useState('all');
  const [gradeFilterType, setGradeFilterType] = useState('all');

  const [saving, setSaving] = useState(false);

  useEffect(() => { loadData(); }, [user]);

  async function loadData() {
    if (!user) return;
    setLoading(true);
    const [subjectsRes, classesRes, hwRes, gradesRes, studentsRes] = await Promise.all([
      supabase.from('subjects').select('*, classes(*)').eq('teacher_id', user.id),
      supabase.from('classes').select('*'),
      supabase.from('homework').select('*, subjects(name), classes(name)').eq('teacher_id', user.id).order('due_date', { ascending: true }),
      supabase.from('grades').select('*, students(full_name), subjects(name)').eq('teacher_id', user.id).order('date', { ascending: false }).limit(100),
      supabase.from('students').select('*, classes(*)'),
    ]);
    setSubjects(subjectsRes.data ?? []);
    setClasses(classesRes.data ?? []);
    setHomework(hwRes.data ?? []);
    setGrades(gradesRes.data ?? []);
    setStudents(studentsRes.data ?? []);

    // Load attachments for homework
    const hwIds = (hwRes.data ?? []).map(h => h.id);
    if (hwIds.length > 0) {
      const { data: atts } = await supabase.from('attachments').select('*').eq('entity_type', 'homework').in('entity_id', hwIds);
      const attMap: Record<string, Attachment[]> = {};
      (atts ?? []).forEach(a => {
        if (!attMap[a.entity_id]) attMap[a.entity_id] = [];
        attMap[a.entity_id].push(a);
      });
      setAttachments(attMap);
    }
    setLoading(false);
  }

  async function saveHomework() {
    if (!user || !hwForm.title.trim() || !hwForm.subject_id || !hwForm.due_date) return;
    setSaving(true);
    const { data: hw } = await supabase.from('homework').insert({ ...hwForm, teacher_id: user.id }).select().single();
    if (hw && hwFiles.length > 0) {
      for (const file of hwFiles) {
        const filePath = `${user.id}/${hw.id}/${Date.now()}_${file.name}`;
        await supabase.storage.from('homework-files').upload(filePath, file);
        await supabase.from('attachments').insert({
          entity_type: 'homework',
          entity_id: hw.id,
          file_name: file.name,
          file_path: filePath,
          file_size: file.size,
          mime_type: file.type,
          uploaded_by: user.id,
        });
      }
    }
    setHwForm({ subject_id: '', class_id: '', title: '', description: '', due_date: '' });
    setHwFiles([]);
    setShowHwForm(false);
    setSaving(false);
    loadData();
  }

  async function saveGrade() {
    if (!user || !gradeForm.student_id || !gradeForm.subject_id || !gradeForm.value) return;
    setSaving(true);
    await supabase.from('grades').insert({
      student_id: gradeForm.student_id,
      subject_id: gradeForm.subject_id,
      value: parseFloat(gradeForm.value),
      max_value: parseFloat(gradeForm.max_value),
      date: gradeForm.date,
      type: gradeForm.type,
      comment: gradeForm.comment || null,
      teacher_id: user.id,
    });
    setGradeForm({ student_id: '', subject_id: '', value: '', max_value: '20', date: new Date().toISOString().split('T')[0], type: 'devoir', comment: '' });
    setShowGradeForm(false);
    setSaving(false);
    loadData();
  }

  async function deleteHomework(id: string) {
    await supabase.from('homework').delete().eq('id', id);
    loadData();
  }

  async function downloadAttachment(att: Attachment) {
    const { data } = await supabase.storage.from('homework-files').createSignedUrl(att.file_path, 3600);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank');
  }

  const filteredHomework = homework.filter(h => {
    if (hwFilterSubject !== 'all' && h.subject_id !== hwFilterSubject) return false;
    if (hwFilterClass !== 'all' && h.class_id !== hwFilterClass) return false;
    return true;
  });

  const filteredGrades = grades.filter(g => {
    if (gradeFilterStudent !== 'all' && g.student_id !== gradeFilterStudent) return false;
    if (gradeFilterSubject !== 'all' && g.subject_id !== gradeFilterSubject) return false;
    if (gradeFilterType !== 'all' && g.type !== gradeFilterType) return false;
    return true;
  });

  if (loading) {
    return (
      <Layout nav={nav} activeSection={section} onSectionChange={s => setSection(s as Section)} sectionTitle={sectionTitles[section]}>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout nav={nav} activeSection={section} onSectionChange={s => setSection(s as Section)} sectionTitle={sectionTitles[section]}>
      {section === 'dashboard' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
            <StatCard title="Mes matières" value={subjects.length} icon={<BookOpen className="w-6 h-6 text-white" />} color="bg-blue-500" />
            <StatCard title="Devoirs assignés" value={homework.length} icon={<ClipboardList className="w-6 h-6 text-white" />} color="bg-indigo-500" />
            <StatCard title="Notes saisies" value={grades.length} icon={<Award className="w-6 h-6 text-white" />} color="bg-teal-500" />
            <StatCard title="Élèves suivis" value={[...new Set(grades.map(g => g.student_id))].length} icon={<Users className="w-6 h-6 text-white" />} color="bg-sky-500" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-semibold text-slate-800 mb-4">Devoirs récents</h3>
              {homework.length === 0 ? <p className="text-slate-400 text-sm">Aucun devoir</p> : (
                <div className="space-y-3">
                  {homework.slice(0, 5).map(hw => (
                    <div key={hw.id} className="flex items-start gap-3 py-2 border-b border-slate-50 last:border-0">
                      <div className="w-2 h-2 rounded-full bg-blue-400 mt-1.5 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-slate-700">{hw.title}</p>
                        <p className="text-xs text-slate-400">{(hw as any).subjects?.name} — {(hw as any).classes?.name} — Pour le {new Date(hw.due_date).toLocaleDateString('fr-FR')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-semibold text-slate-800 mb-4">Dernières notes saisies</h3>
              {grades.length === 0 ? <p className="text-slate-400 text-sm">Aucune note</p> : (
                <div className="space-y-2">
                  {grades.slice(0, 5).map(g => (
                    <div key={g.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                      <div>
                        <p className="text-sm font-medium text-slate-700">{(g as any).students?.full_name}</p>
                        <p className="text-xs text-slate-400">{(g as any).subjects?.name} — {g.type}</p>
                      </div>
                      <span className={`font-bold text-sm ${(g.value / g.max_value) >= 0.5 ? 'text-emerald-600' : 'text-red-600'}`}>{g.value}/{g.max_value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'subjects' && (
        <div className="space-y-4">
          {subjects.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
              <BookOpen className="w-12 h-12 text-slate-200 mx-auto mb-3" />
              <p className="text-slate-400">Aucune matière assignée. Contactez l'administration.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {subjects.map(subject => (
                <div key={subject.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-md transition-shadow">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-lg flex-shrink-0">
                      {subject.name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-800">{subject.name}</h4>
                      <p className="text-sm text-slate-500">{(subject as any).classes?.name ?? 'Classe non assignée'}</p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-lg font-medium">
                        Coeff. {subject.coefficient}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'homework' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <button onClick={() => setShowHwForm(true)}
              className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Nouveau devoir
            </button>
          </div>

          {showHwForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Nouveau devoir</h3>
                <button onClick={() => { setShowHwForm(false); setHwFiles([]); }}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Titre *</label>
                  <input value={hwForm.title} onChange={e => setHwForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" placeholder="Titre du devoir" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Matière *</label>
                  <select value={hwForm.subject_id} onChange={e => {
                    const sub = subjects.find(s => s.id === e.target.value);
                    setHwForm(f => ({ ...f, subject_id: e.target.value, class_id: sub?.class_id ?? '' }));
                  }} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                    <option value="">Sélectionner...</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Classe</label>
                  <select value={hwForm.class_id} onChange={e => setHwForm(f => ({ ...f, class_id: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                    <option value="">Sélectionner...</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Date limite *</label>
                  <input type="date" value={hwForm.due_date} onChange={e => setHwForm(f => ({ ...f, due_date: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Description</label>
                  <textarea value={hwForm.description} onChange={e => setHwForm(f => ({ ...f, description: e.target.value }))}
                    rows={3} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500 resize-none" placeholder="Détails du devoir..." />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-slate-500 mb-1 block">Pièces jointes (images, PDF)</label>
                  <div className="border-2 border-dashed border-slate-200 rounded-xl p-4">
                    <input type="file" multiple accept="image/*,application/pdf" onChange={e => setHwFiles(Array.from(e.target.files ?? []))}
                      className="w-full text-sm text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
                    {hwFiles.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {hwFiles.map((f, i) => (
                          <span key={i} className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg text-xs">
                            <Paperclip className="w-3 h-3" /> {f.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => { setShowHwForm(false); setHwFiles([]); }} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={saveHomework} disabled={saving}
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm">
              <Filter className="w-4 h-4" /> Filtrer :
            </div>
            <select value={hwFilterSubject} onChange={e => setHwFilterSubject(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500">
              <option value="all">Toutes les matières</option>
              {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={hwFilterClass} onChange={e => setHwFilterClass(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500">
              <option value="all">Toutes les classes</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Titre</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Matière</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Classe</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Date limite</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Fichiers</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredHomework.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400 text-sm">Aucun devoir</td></tr>
                ) : filteredHomework.map(hw => {
                  const atts = attachments[hw.id] ?? [];
                  return (
                    <tr key={hw.id} className="hover:bg-slate-50/50">
                      <td className="px-6 py-3">
                        <p className="text-sm font-medium text-slate-700">{hw.title}</p>
                        {hw.description && <p className="text-xs text-slate-400 truncate max-w-xs">{hw.description}</p>}
                      </td>
                      <td className="px-6 py-3 text-sm text-slate-600">{(hw as any).subjects?.name}</td>
                      <td className="px-6 py-3 text-sm text-slate-600">{(hw as any).classes?.name}</td>
                      <td className="px-6 py-3">
                        <span className={`text-sm font-medium ${new Date(hw.due_date) < new Date() ? 'text-red-600' : 'text-slate-700'}`}>
                          {new Date(hw.due_date).toLocaleDateString('fr-FR')}
                        </span>
                      </td>
                      <td className="px-6 py-3">
                        {atts.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {atts.map(a => (
                              <button key={a.id} onClick={() => downloadAttachment(a)}
                                className="flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-1 rounded-lg text-xs hover:bg-blue-100 transition-colors">
                                <Download className="w-3 h-3" /> {a.file_name.length > 15 ? a.file_name.substring(0, 12) + '...' : a.file_name}
                              </button>
                            ))}
                          </div>
                        ) : <span className="text-slate-300 text-xs">—</span>}
                      </td>
                      <td className="px-6 py-3">
                        <button onClick={() => deleteHomework(hw.id)} className="text-red-400 hover:text-red-600 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'grades' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <button onClick={() => setShowGradeForm(true)}
              className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Saisir une note
            </button>
          </div>

          {showGradeForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800">Saisir une note</h3>
                <button onClick={() => setShowGradeForm(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Élève *</label>
                  <select value={gradeForm.student_id} onChange={e => setGradeForm(f => ({ ...f, student_id: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                    <option value="">Sélectionner...</option>
                    {students.map(s => <option key={s.id} value={s.id}>{s.full_name} ({(s as any).classes?.name})</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Matière *</label>
                  <select value={gradeForm.subject_id} onChange={e => setGradeForm(f => ({ ...f, subject_id: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                    <option value="">Sélectionner...</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Type</label>
                  <select value={gradeForm.type} onChange={e => setGradeForm(f => ({ ...f, type: e.target.value as any }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                    {gradeTypes.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Note *</label>
                  <input type="number" min="0" step="0.25" value={gradeForm.value} onChange={e => setGradeForm(f => ({ ...f, value: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" placeholder="0" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Note max</label>
                  <input type="number" min="1" value={gradeForm.max_value} onChange={e => setGradeForm(f => ({ ...f, max_value: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Date</label>
                  <input type="date" value={gradeForm.date} onChange={e => setGradeForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="text-xs text-slate-500 mb-1 block">Commentaire</label>
                  <input value={gradeForm.comment} onChange={e => setGradeForm(f => ({ ...f, comment: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" placeholder="Optionnel..." />
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button onClick={() => setShowGradeForm(false)} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Annuler</button>
                <button onClick={saveGrade} disabled={saving}
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2 text-slate-500 text-sm">
              <Filter className="w-4 h-4" /> Filtrer :
            </div>
            <select value={gradeFilterStudent} onChange={e => setGradeFilterStudent(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500">
              <option value="all">Tous les élèves</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
            <select value={gradeFilterSubject} onChange={e => setGradeFilterSubject(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500">
              <option value="all">Toutes les matières</option>
              {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={gradeFilterType} onChange={e => setGradeFilterType(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500">
              <option value="all">Tous les types</option>
              {gradeTypes.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Élève</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Matière</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Type</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Note</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Date</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Commentaire</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredGrades.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400 text-sm">Aucune note saisie</td></tr>
                ) : filteredGrades.map(g => (
                  <tr key={g.id} className="hover:bg-slate-50/50">
                    <td className="px-6 py-3 text-sm font-medium text-slate-700">{(g as any).students?.full_name}</td>
                    <td className="px-6 py-3 text-sm text-slate-600">{(g as any).subjects?.name}</td>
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
      )}
    </Layout>
  );
}
