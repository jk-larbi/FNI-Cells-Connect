import React from 'react';
import { ArrowUpRight, Award, BookOpen, CalendarDays, CheckCircle2, ChevronRight, Clock3, FileCheck2, GraduationCap, Image as ImageIcon, Library, Users } from 'lucide-react';
import { Assignment, AssignmentSubmission, LearningEvent, LearningPortalSection, LearningResource, Quiz, QuizAttempt } from '../../types/learning';
import './learningTutorOverview.css';

type UpcomingDeadline = { id: string; type: 'assignment' | 'quiz'; title: string; dueDate: string; totalMarks: number };
interface Props {
  firstName: string; assignments: Assignment[]; quizzes: Quiz[]; events: LearningEvent[];
  submissions: AssignmentSubmission[]; resources: LearningResource[]; pendingAssignmentsCount: number;
  pendingQuizzesCount: number; progressRate: number; upcomingDeadlines: UpcomingDeadline[];
  recentQuizResults: QuizAttempt[]; completedActivitiesCount: number;
  onNavigateSection: (section: LearningPortalSection) => void;
}
const formatDate = (value?: string) => {
  if (!value) return 'Date not set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not set' : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
const statusLabel = (value: string) => value.replace(/_/g, ' ');

export const LearningTutorOverview: React.FC<Props> = props => {
  const { firstName, assignments, quizzes, events, submissions, resources, pendingAssignmentsCount, pendingQuizzesCount, progressRate, upcomingDeadlines, recentQuizResults, completedActivitiesCount, onNavigateSection } = props;
  const modules = [
    { id: 'assignments' as LearningPortalSection, title: 'Assignments', description: 'Review tasks and submit your work.', count: assignments.length, icon: BookOpen },
    { id: 'quizzes' as LearningPortalSection, title: 'Quizzes', description: 'Complete available knowledge checks.', count: quizzes.length, icon: FileCheck2 },
    { id: 'participation' as LearningPortalSection, title: 'Participation', description: 'Review your learning activity.', count: submissions.length + recentQuizResults.length, icon: Users },
    { id: 'grades' as LearningPortalSection, title: 'Grades & Scores', description: 'See evaluated submissions and results.', count: recentQuizResults.length, icon: Award },
    { id: 'events' as LearningPortalSection, title: 'Upcoming Events', description: 'View scheduled learning sessions.', count: events.length, icon: CalendarDays },
    { id: 'materials' as LearningPortalSection, title: 'Learning Materials', description: 'Open shared study resources.', count: resources.length, icon: Library },
    { id: 'gallery' as LearningPortalSection, title: 'Media Gallery', description: 'Browse ministry learning media.', icon: ImageIcon },
  ];
  return (
    <div className="fni-learning-tutor-overview">
      <header className="fni-lt-heading">
        <div><p className="fni-lt-eyebrow">LEARNING &amp; DEVELOPMENT</p><h1>Learning Portal</h1><p>Welcome back, {firstName}. Complete your ministry leadership modules, quizzes, and assignments.</p></div>
        <div className="fni-lt-heading-actions"><span className="fni-lt-progress-badge">Personal progress: {progressRate}%</span></div>
      </header>

      <section className="fni-lt-kpis" aria-label="Your learning summary">
        <article><span>Available assignments</span><strong>{assignments.length}</strong><small>Published for your fellowship</small></article>
        <article className={pendingAssignmentsCount > 0 ? 'is-highlighted' : ''}><span>Pending assignments</span><strong>{pendingAssignmentsCount}</strong><small>Still to submit</small></article>
        <article><span>Available quizzes</span><strong>{quizzes.length}</strong><small>{pendingQuizzesCount} not yet completed</small></article>
        <article><span>Completed activities</span><strong>{completedActivitiesCount}</strong><small>Assignments and quizzes completed</small></article>
      </section>

      <section className="fni-lt-modules" aria-label="Learning spaces">
        <div className="fni-lt-section-heading">
          <div>
            <h2>Your learning spaces</h2>
            <p>Open a section to continue your learning and track your progress.</p>
          </div>
        </div>
        <div className="fni-lt-module-grid">
          {modules.map(module => {
            const Icon = module.icon;
            return (
              <button type="button" key={module.id} className="fni-lt-module-card" onClick={() => onNavigateSection(module.id)}>
                <span className="fni-lt-module-icon"><Icon className="h-4 w-4" /></span>
                <span className="fni-lt-module-copy">
                  <strong>{module.title}</strong>
                  <small>{module.description}</small>
                </span>
                <span className="fni-lt-module-count">{typeof module.count === 'number' ? module.count : 0}</span>
                <ChevronRight className="fni-lt-module-arrow h-4 w-4" />
              </button>
            );
          })}
        </div>
      </section>

      <section className="fni-lt-two-column fni-lt-reference-panels">
        <article className="fni-lt-panel" aria-label="Pending assignments and quizzes">
          <div className="fni-lt-panel-heading"><div><div><h2>Pending assignments &amp; quizzes</h2><p>Published assessments that still need your attention.</p></div></div><button type="button" onClick={() => onNavigateSection('assignments')}>View all <ArrowUpRight className="h-4 w-4" /></button></div>
          {upcomingDeadlines.length ? <div className="fni-lt-list">{upcomingDeadlines.slice(0, 5).map(item => (
            <button type="button" key={item.type + ':' + item.id} onClick={() => onNavigateSection(item.type === 'assignment' ? 'assignments' : 'quizzes')}>
              <span className="fni-lt-list-icon">{item.type === 'assignment' ? <BookOpen className="h-4 w-4" /> : <FileCheck2 className="h-4 w-4" />}</span>
              <span className="fni-lt-list-copy"><strong>{item.title}</strong><small>{item.type === 'assignment' ? 'Assignment' : 'Quiz'} · {item.totalMarks ?? '—'} marks · Due {formatDate(item.dueDate)}</small></span>
              <span className="fni-lt-list-date">Open</span>
            </button>
          ))}</div> : <div className="fni-lt-empty"><CheckCircle2 className="h-5 w-5" /><strong>No pending deadlines</strong><p>New published assessments will appear here when they have a due date.</p></div>}
          <div className="fni-lt-panel-footer"><span>{pendingAssignmentsCount} pending assignment(s) · {pendingQuizzesCount} quiz(es) not completed</span><button type="button" onClick={() => onNavigateSection('quizzes')}>Open quizzes <ChevronRight className="h-4 w-4" /></button></div>
        </article>

        <article className="fni-lt-panel" aria-label="Recent quiz results and learning materials">
          <div className="fni-lt-panel-heading"><div><div><h2>Recent quiz results &amp; materials</h2><p>Your released results and shared study resources.</p></div></div><button type="button" onClick={() => onNavigateSection('grades')}>View all <ArrowUpRight className="h-4 w-4" /></button></div>
          {recentQuizResults.length ? <div className="fni-lt-list">{recentQuizResults.slice(0, 3).map(item => (
            <div className="fni-lt-result-row" key={item.id}>
              <span className="fni-lt-list-copy"><strong>{item.quiz_title || 'Quiz'}</strong><small>Completed {formatDate(item.completed_at)}</small></span>
              <span className={item.passed ? 'fni-lt-result-status is-success' : 'fni-lt-result-status is-warning'}>{item.percentage}%</span>
            </div>
          ))}</div> : <div className="fni-lt-empty"><Award className="h-5 w-5" /><strong>No released quiz results</strong><p>Released results will appear here after your quizzes are graded.</p></div>}
          <div className="fni-lt-material-list">
            {resources.slice(0, 3).map(resource => (
              <button type="button" key={resource.id} onClick={() => onNavigateSection('materials')}>
                <span className="fni-lt-list-icon"><Library className="h-4 w-4" /></span>
                <span className="fni-lt-list-copy"><strong>{resource.title}</strong><small>Learning material</small></span>
                <span className="fni-lt-list-date">Preview</span>
              </button>
            ))}
            {!resources.length && <p className="fni-lt-no-materials">No learning materials have been published yet.</p>}
          </div>
        </article>
      </section>
    </div>
  );
};
