import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type UserRole = 'parent' | 'teacher' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  address?: string;
  avatar_url?: string;
  created_at: string;
}

export interface Class {
  id: string;
  name: string;
  level?: string;
  academic_year: string;
  created_at: string;
}

export interface Student {
  id: string;
  full_name: string;
  date_of_birth?: string;
  class_id?: string;
  parent_id: string;
  transport_address?: string;
  photo_url?: string;
  created_at: string;
  classes?: Class;
  profiles?: Profile;
}

export interface Subject {
  id: string;
  name: string;
  class_id?: string;
  teacher_id?: string;
  coefficient: number;
  created_at: string;
  classes?: Class;
  profiles?: Profile;
}

export interface Attendance {
  id: string;
  student_id: string;
  date: string;
  status: 'present' | 'absent' | 'late';
  reason?: string;
  noted_by?: string;
  created_at: string;
  students?: Student;
}

export interface Grade {
  id: string;
  student_id: string;
  subject_id: string;
  value: number;
  max_value: number;
  date: string;
  type: 'devoir' | 'examen' | 'controle' | 'oral';
  comment?: string;
  teacher_id?: string;
  created_at: string;
  students?: Student;
  subjects?: Subject;
}

export interface Homework {
  id: string;
  subject_id: string;
  class_id: string;
  title: string;
  description?: string;
  due_date: string;
  teacher_id: string;
  created_at: string;
  subjects?: Subject;
  classes?: Class;
  profiles?: Profile;
}

export interface TransportNotification {
  id: string;
  student_id: string;
  message: string;
  eta_minutes: number;
  is_read: boolean;
  sent_at: string;
  students?: Student;
}

export interface FinancialTransaction {
  id: string;
  type: 'revenue' | 'expense';
  category: string;
  amount: number;
  description?: string;
  date: string;
  created_by?: string;
  created_at: string;
}

export interface SchoolEvent {
  id: string;
  title: string;
  description?: string;
  event_date: string;
  location?: string;
  type: 'general' | 'holiday' | 'meeting' | 'exam' | 'activity';
  created_by?: string;
  created_at: string;
}

export interface Attachment {
  id: string;
  entity_type: 'homework' | 'financial' | 'quote';
  entity_id: string;
  file_name: string;
  file_path: string;
  file_size?: number;
  mime_type?: string;
  uploaded_by?: string;
  created_at: string;
}

export interface Quote {
  id: string;
  quote_number: string;
  parent_id?: string;
  student_id?: string;
  title: string;
  description?: string;
  amount: number;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
  due_date?: string;
  created_by?: string;
  created_at: string;
  profiles?: Profile;
  students?: Student;
}
