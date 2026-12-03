import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync('supabase/migrations/20261120145000_secure_learning_quiz_tables_and_answer_key_isolation.sql', 'utf8');
const retryMigration = readFileSync('supabase/migrations/20261120145300_make_quiz_attempt_submission_idempotent.sql', 'utf8');
const schedulingMigration = readFileSync('supabase/migrations/20261203150000_quiz_scheduling_audience_and_result_audit.sql', 'utf8');
const attachmentMigration = readFileSync('supabase/migrations/20261203170000_quiz_private_attachments.sql', 'utf8');
const lifecyclePushMigration = readFileSync('supabase/migrations/20261203180000_quiz_lifecycle_push_delivery.sql', 'utf8');
const edge = readFileSync('supabase/functions/learning-portal/index.ts', 'utf8');
const pushEdge = readFileSync('supabase/functions/fni-web-push/index.ts', 'utf8');
const service = readFileSync('src/services/learningService.ts', 'utf8');
const notificationService = readFileSync('src/services/notificationService.ts', 'utf8');
const quizView = readFileSync('src/components/learning/LearningQuizzesView.tsx', 'utf8');
const overviewView = readFileSync('src/components/learning/LearningOverviewView.tsx', 'utf8');
const gradesView = readFileSync('src/components/learning/LearningGradesView.tsx', 'utf8');
const authContext = readFileSync('src/context/AuthContext.tsx', 'utf8');
const cloudSync = readFileSync('src/services/cloudSyncService.ts', 'utf8');
const supabaseClient = readFileSync('src/lib/supabase.ts', 'utf8');

assert.match(migration, /create table if not exists public\.learning_quiz_answer_keys/i);
assert.match(migration, /revoke all on public\.learning_quiz_answer_keys from anon,authenticated,public/i);
assert.match(migration, /revoke all on public\.learning_quiz_attempts from anon,authenticated,public/i);
assert.match(migration, /revoke all on public\.learning_quiz_sessions from anon,authenticated,public/i);
assert.match(migration, /alter table public\.learning_quiz_answer_keys enable row level security/i);
assert.match(migration, /learning_quiz_sync_state_owner_read/i);
assert.match(migration, /updated_at timestamptz not null default now\(\)/i);
assert.match(migration, /is_active boolean not null default true/i);
assert.match(schedulingMigration, /status in \('draft','scheduled','published','archived'\)/i);
assert.match(schedulingMigration, /audience_scope in \('all_tutors','selected_cells'\)/i);
assert.match(schedulingMigration, /learning_quiz_result_audit/i);
assert.match(schedulingMigration, /enable row level security/i);
assert.match(schedulingMigration, /revoke all on public\.learning_quiz_result_audit from anon, authenticated, public/i);
assert.match(schedulingMigration, /attachments jsonb/i);
assert.match(schedulingMigration, /create policy learning_quiz_questions_published_read/i);
assert.match(schedulingMigration, /cron\.schedule/i);
assert.match(schedulingMigration, /fni-quiz-lifecycle-notifications/i);
assert.match(schedulingMigration, /interval '15 minutes'/i);
assert.match(attachmentMigration, /fni-quiz-attachments/i);
assert.ok(attachmentMigration.includes("p.role = 'tutor'"));
assert.match(attachmentMigration, /FNI admins upload quiz attachments/i);
assert.match(attachmentMigration, /Eligible FNI users read quiz attachments/i);
assert.ok(attachmentMigration.includes("p.role = 'tutor'"));
assert.ok(attachmentMigration.includes("q.status = 'published'"));
assert.match(lifecyclePushMigration, /create extension if not exists pg_net/i);
assert.match(lifecyclePushMigration, /vault\.create_secret/i);
assert.match(lifecyclePushMigration, /get_quiz_push_cron_token/i);
assert.match(lifecyclePushMigration, /net\.http_post/i);
assert.match(lifecyclePushMigration, /fni-quiz-push-dispatch/i);




assert.match(edge, /auth\.getUser\(\)/);
assert.match(edge, /ADMIN_ROLES/);
assert.match(edge, /SUPABASE_SERVICE_ROLE_KEY/);
assert.match(edge, /action === "submit_attempt"/);
assert.match(retryMigration, /unique index if not exists learning_quiz_attempts_session_unique_idx/i);
assert.match(edge, /eq\("session_id", session\.id\)/);
assert.match(edge, /session\.question_ids/);
assert.match(edge, /questions: sessionQuestions/);
assert.match(edge, /is_active/);
assert.match(edge, /scoreAutomaticText/);
assert.match(edge, /action === "grade_attempt"/);
assert.match(edge, /action === "release_all"/);
assert.match(edge, /action === "release_results"/);
assert.match(edge, /action === "get_community_analytics"/);
assert.match(edge, /action === "get_result_audit"/);
assert.match(edge, /learning_quiz_result_audit/);
assert.match(edge, /reverting the grading update/);
assert.match(edge, /reverting publication/);

const communityAnalyticsAction = edge.slice(edge.indexOf('if (action === "get_community_analytics")'));
assert.match(communityAnalyticsAction, /const releasedRows = rows\.filter/);
assert.match(edge, /target_cell_ids/);
assert.match(edge, /learning_quiz_result_audit/);
assert.match(edge, /released_at: body.releaseResults/);
assert.match(edge, /released_at: new Date\(\)\.toISOString\(\)/);
assert.match(edge, /participants: new Set\(participationItems\.map\(\(a: any\) => a\.tutor_id\)\)/);
assert.match(edge, /filter\(\(cell: any\) => cell\.releasedParticipants >= 3\)/);

assert.match(edge, /results_released/);
assert.match(edge, /awaiting_results/);
assert.match(edge, /learning_quiz_answer_keys/);

assert.match(service, /functions\.invoke\('learning-portal'/);
assert.doesNotMatch(service, /from\(['"]learning_quiz_answer_keys['"]\)/);
assert.match(service, /action: 'submit_attempt'/);
assert.match(service, /action: 'get_attempts'/);
assert.match(service, /getQuizTargetCells/);
assert.ok(service.includes("query.in('status', ['scheduled', 'published'])"));
assert.match(service, /uploadQuizQuestionAttachment/);
assert.match(service, /createSignedUrl/);
assert.match(service, /storage_path/);
assert.match(service, /getQuizResultAudit/);
assert.doesNotMatch(service, /id: 'tutor_community'/);
assert.ok(notificationService.includes("functions.invoke('fni-web-push'"));
assert.match(notificationService, /action: 'send_notification'/);
assert.match(pushEdge, /action === "send_notification"/);
assert.match(pushEdge, /device_tokens/);
assert.match(pushEdge, /sendFcm/);
assert.match(pushEdge, /x-fni-quiz-cron-token/);
assert.match(pushEdge, /get_quiz_push_cron_token/);
assert.match(pushEdge, /Invalid internal dispatcher token/);


assert.match(service, /questions_uploaded/);
assert.match(service, /releaseQuizResults/);
assert.match(service, /getCommunityQuizAnalytics/);
assert.match(service, /Africa\/Accra/);

assert.match(quizView, /startQuizAttempt\(quiz\.id/);
assert.match(quizView, /quizSessionId/);
assert.match(quizView, /handleSaveQuiz\('scheduled'\)/);
assert.match(quizView, /Selected cells only/);
assert.match(quizView, /Questions not uploaded yet/);
assert.match(quizView, /Community Performance/);
assert.match(quizView, /Release Results/);
assert.match(quizView, /Results Audit/);
assert.match(quizView, /flex-wrap items-center gap-1 max-w-full/);
assert.match(quizView, /Quiz Results Audit History/);
assert.match(quizView, /type="file"/);
assert.match(quizView, /handleUploadQuestionAttachment/);
assert.match(quizView, /draftQuizId/);

assert.match(quizView, /Publish Questions/);

assert.match(quizView, /saveQuizDraftAnswers\(activeQuizForTest\.id/);
assert.match(authContext, /fni_learning_quiz_questions_v2/);
assert.match(authContext, /privilegedRoles/);
assert.match(cloudSync, /'learning_quiz_sync_state'/);
assert.match(cloudSync, /'learning_quizzes'/);
assert.match(overviewView, /learning_quiz_sync_state/);
assert.match(gradesView, /learning_quiz_sync_state/);
assert.doesNotMatch(supabaseClient, /SUPABASE_SERVICE_ROLE_KEY|service_role/i);

console.log('Learning Portal security checks passed: answer keys and attempts are server-only, quiz grading is server-side, and tutor sessions/drafts sync through protected server actions.');
