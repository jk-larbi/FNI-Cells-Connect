import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const ADMIN_ROLES = ["admin", "super_admin", "national_admin"];
const cleanAnswers = (answers: Record<string, unknown>, questionIds: Set<string>) => {
  const clean: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(answers || {})) {
    if (questionIds.has(id)) clean[id] = value;
  }
  return clean;
};
const scoreAutomaticText = (answer: unknown, key: any, maxPoints: number) => {
  const text = String(answer ?? "").trim().toLowerCase();
  const expected = String(key?.expected_answer || key?.correct_answer || "").trim().toLowerCase();
  const alternatives = Array.isArray(key?.acceptable_alternatives) ? key.acceptable_alternatives.map((x: unknown) => String(x).trim().toLowerCase()) : [];
  const keywords = Array.isArray(key?.keywords) ? key.keywords.map((x: unknown) => String(x).trim().toLowerCase()).filter(Boolean) : [];
  const matched: string[] = [];
  let points = 0;
  if (!text) return { points, matched };
  if (expected && text === expected) return { points: maxPoints, matched };
  if (alternatives.some((alt: string) => alt && (text === alt || text.includes(alt)))) return { points: maxPoints, matched };
  for (const keyword of keywords) if (text.includes(keyword)) matched.push(keyword);
  if (keywords.length) {
    const ratio = matched.length / keywords.length;
    if (ratio >= 0.75) points = maxPoints;
    else if (ratio >= 0.5) points = Math.round(maxPoints * 0.7);
    else if (ratio >= 0.25) points = Math.round(maxPoints * 0.4);
  } else if (expected && text.length >= 10 && expected.includes(text)) {
    points = Math.round(maxPoints * 0.5);
  }
  return { points, matched };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Server configuration is incomplete" }, 503);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: profile, error: profileError } = await db.from("profiles")
    .select("id,role,is_active,full_name,cell_id,cell_name")
    .eq("supabase_user_id", authData.user.id).maybeSingle();
  if (profileError || !profile?.is_active) return json({ error: "An active FNI profile is required" }, 403);
  const isAdmin = ADMIN_ROLES.includes(profile.role);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  const action = String(body?.action || "");
  const fail = (message: string, status = 400) => json({ error: message }, status);
  const requireAdmin = () => isAdmin ? null : fail("Administrator access required", 403);

  const syncState = async (quizId: string, tutorId: string, eventType: string, attemptId: string | null = null) => {
    const { error } = await db.from("learning_quiz_sync_state").upsert({
      id: quizId + ":" + tutorId,
      quiz_id: quizId,
      tutor_id: tutorId,
      attempt_id: attemptId,
      event_type: eventType,
      updated_at: new Date().toISOString(),
    });
    if (error) console.error("Quiz sync marker update failed:", error.message);
  };

  const fetchQuestions = async (quizId: string) => {
    const { data, error } = await db.from("learning_quiz_questions").select("*").eq("quiz_id", quizId).eq("is_active", true).order("created_at", { ascending: true });
    if (error) throw error;
    return data || [];
  };

  const fetchAnswerKeys = async (quizId: string) => {
    const { data, error } = await db.from("learning_quiz_answer_keys").select("*").eq("quiz_id", quizId);
    if (error) throw error;
    return data || [];
  };

  if (action === "get_editor_questions") {
    const denied = requireAdmin(); if (denied) return denied;
    if (!body.quizId) return fail("Quiz ID is required");
    const [questions, keys] = await Promise.all([fetchQuestions(body.quizId), fetchAnswerKeys(body.quizId)]);
    const byId = new Map(keys.map((k: any) => [k.question_id, k]));
    return json(questions.map((q: any) => {
      const key: any = byId.get(q.id) || {};
      return {
        ...q,
        correct_answer: key.correct_answer,
        explanation: key.explanation,
        expected_answer: key.expected_answer,
        acceptable_alternatives: key.acceptable_alternatives || [],
        keywords: key.keywords || [],
      };
    }));
  }

  if (action === "save_quiz") {
    const denied = requireAdmin(); if (denied) return denied;
    const quiz = body.quiz;
    const questions = Array.isArray(body.questions) ? body.questions : [];
    if (!quiz?.id || !String(quiz.title || "").trim()) return fail("Quiz title and ID are required");
    const desiredStatus = ["draft", "scheduled", "published", "archived"].includes(quiz.status) ? quiz.status : "draft";
    if (desiredStatus === "published" && questions.length === 0) return fail("Upload at least one question before publishing this quiz");
    const audienceScope = quiz.audience_scope === "selected_cells" ? "selected_cells" : "all_tutors";
    const targetCellIds = Array.isArray(quiz.target_cell_ids) ? [...new Set(quiz.target_cell_ids.map((id: unknown) => String(id)))].filter(Boolean) : [];
    if (audienceScope === "selected_cells" && targetCellIds.length === 0) return fail("Select at least one target cell.");
    if (desiredStatus === "scheduled" && !quiz.timing_settings?.opens_at) return fail("A scheduled date and start time are required.");
    const quizRow = {
      id: String(quiz.id),
      title: String(quiz.title).trim(),
      description: String(quiz.description || ""),
      instructions: String(quiz.instructions || ""),
      time_limit_minutes: Number(quiz.time_limit_minutes || 0),
      passing_score: Number(quiz.passing_score ?? 70),
      total_points: Number(quiz.total_points ?? 100),
      mcq_points: Number(quiz.mcq_points ?? 0),
      subjective_points: Number(quiz.subjective_points ?? 0),
      has_mcq: Boolean(quiz.has_mcq),
      has_subjective: Boolean(quiz.has_subjective),
      published_at: quiz.published_at || null,
      scheduled_at: desiredStatus === "scheduled" ? (quiz.scheduled_at || quiz.timing_settings?.opens_at || null) : (quiz.scheduled_at || null),
      audience_scope: audienceScope,
      target_cell_ids: targetCellIds,
      due_date: quiz.due_date || quiz.timing_settings?.closes_at || quiz.timing_settings?.opens_at,
      status: "draft",
      results_released: false,
      timing_settings: quiz.timing_settings || {},
      created_by: profile.id,
      updated_at: new Date().toISOString(),
    };
    const { error: quizError } = await db.from("learning_quizzes").upsert(quizRow);
    if (quizError) return fail("Could not save quiz: " + quizError.message, 400);

    const { error: deactivateError } = await db.from("learning_quiz_questions")
      .update({ is_active: false }).eq("quiz_id", quizRow.id);
    if (deactivateError) return fail("Could not version existing quiz questions: " + deactivateError.message, 400);

    const questionRows: any[] = [];
    const keyRows: any[] = [];
    for (let index = 0; index < questions.length; index++) {
      const q = questions[index] || {};
      const section = q.section === "subjective" || q.question_type === "written" || q.question_type === "short_answer" ? "subjective" : "mcq";
      const qid = "q-" + crypto.randomUUID();
      const questionType = section === "subjective" ? (q.question_type === "short_answer" ? "short_answer" : "written") : (q.question_type === "true_false" ? "true_false" : "multiple_choice");
      questionRows.push({
        id: qid, quiz_id: quizRow.id, section,
        question_text: String(q.question_text || ""),
        instructions: String(q.instructions || ""),
        attachments: Array.isArray(q.attachments) ? q.attachments : [],
        question_type: questionType,
        options: Array.isArray(q.options) ? q.options : [],
        points: Number(q.points || 10),
        marking_method: section === "subjective" ? (q.marking_method === "automatic" ? "automatic" : "manual") : null,
        is_active: true,
      });
      keyRows.push({
        question_id: qid, quiz_id: quizRow.id,
        correct_answer: q.correct_answer === undefined || q.correct_answer === null ? (section === 'mcq' ? '0' : null) : String(q.correct_answer),
        explanation: String(q.explanation || ""),
        expected_answer: String(q.expected_answer || ""),
        acceptable_alternatives: Array.isArray(q.acceptable_alternatives) ? q.acceptable_alternatives : [],
        keywords: Array.isArray(q.keywords) ? q.keywords : [],
      });
    }
    if (questionRows.length) {
      const { error: qError } = await db.from("learning_quiz_questions").insert(questionRows);
      if (qError) return fail("Could not save quiz questions: " + qError.message, 400);
      const { error: kError } = await db.from("learning_quiz_answer_keys").insert(keyRows);
      if (kError) return fail("Could not save protected answer keys: " + kError.message, 400);
    }
    const { error: publishError } = await db.from("learning_quizzes")
      .update({ status: desiredStatus, published_at: quizRow.published_at, updated_at: new Date().toISOString() })
      .eq("id", quizRow.id);
    if (publishError) return fail("Questions were saved but quiz status could not be updated: " + publishError.message, 500);
    quizRow.status = desiredStatus;
    return json({ success: true, quiz: quizRow });
  }

  if (action === "start_attempt" || action === "get_session") {
    if (isAdmin || profile.role !== "tutor") return fail("Only an active tutor can take this quiz", 403);
    if (!body.quizId) return fail("Quiz ID is required");
    const { data: quiz, error: quizError } = await db.from("learning_quizzes").select("*").eq("id", body.quizId).maybeSingle();
    if (quizError || !quiz || quiz.status !== "published") return fail("This quiz is not available", 404);
    if (quiz.audience_scope === "selected_cells" && !(quiz.target_cell_ids || []).includes(profile.cell_id)) return fail("This quiz is not assigned to your cell.", 403);
    const timing = quiz.timing_settings || {};
    const now = new Date();
    const opensAt = timing.opens_at ? new Date(timing.opens_at) : null;
    const closesAt = timing.closes_at ? new Date(timing.closes_at) : (quiz.due_date ? new Date(quiz.due_date) : null);
    if (opensAt && now < opensAt) return fail("This quiz has not opened yet", 409);
    const lateAllowed = Boolean(timing.allow_late_submissions);
    if (closesAt && now > closesAt && !lateAllowed && action !== "get_session") return fail("This quiz has closed", 409);

    let session: any = null;
    if (body.sessionId) {
      const { data } = await db.from("learning_quiz_sessions").select("*")
        .eq("id", body.sessionId).eq("quiz_id", quiz.id).eq("tutor_id", profile.id).is("consumed_at", null).maybeSingle();
      session = data;
      if (!session) return fail("This quiz session is no longer available", 409);
    } else {
      const { data } = await db.from("learning_quiz_sessions").select("*")
        .eq("quiz_id", quiz.id).eq("tutor_id", profile.id).is("consumed_at", null).maybeSingle();
      session = data;
    }
    if (!session && action === "get_session") return fail("No active quiz session was found", 404);
    if (!session) {
      const { count, error: countError } = await db.from("learning_quiz_attempts").select("id", { count: "exact", head: true })
        .eq("quiz_id", quiz.id).eq("tutor_id", profile.id);
      if (countError) return fail("Could not check attempt limit: " + countError.message, 500);
      const maxAttempts = timing.allow_resubmission === false ? 1 : Number(timing.max_attempts ?? 1);
      if (maxAttempts > 0 && (count || 0) >= maxAttempts) return fail("You have reached the maximum allowed attempts", 409);
      const currentQuestions = await fetchQuestions(quiz.id);
      if (!currentQuestions.length) return fail("This quiz has no active questions yet", 409);
      const questionIds = currentQuestions.map((q: any) => q.id);
      const startedAt = now.toISOString();
      const duration = Number(timing.time_limit_minutes ?? quiz.time_limit_minutes ?? 15);
      const expiresAt = duration > 0 ? new Date(now.getTime() + duration * 60000).toISOString() : null;
      const { data, error } = await db.from("learning_quiz_sessions").insert({
        quiz_id: quiz.id, tutor_id: profile.id, started_at: startedAt, expires_at: expiresAt, answers: {}, question_ids: questionIds,
      }).select("*").single();
      if (error) return fail("Could not start quiz session: " + error.message, 500);
      session = data;
      await syncState(quiz.id, profile.id, 'session_started');
    }
    let questionIds = Array.isArray(session.question_ids) ? session.question_ids : [];
    if (!questionIds.length) {
      const currentQuestions = await fetchQuestions(quiz.id);
      if (!currentQuestions.length) return fail("This quiz has no active questions yet", 409);
      questionIds = currentQuestions.map((q: any) => q.id);
      await db.from("learning_quiz_sessions").update({ question_ids: questionIds }).eq("id", session.id);
      session.question_ids = questionIds;
    }
    const { data: sessionQuestions, error: questionError } = await db.from("learning_quiz_questions")
      .select("id,quiz_id,section,question_text,instructions,attachments,question_type,options,points,marking_method")
      .in("id", questionIds).order("created_at", { ascending: true });
    if (questionError || !sessionQuestions?.length) return fail("The questions for this quiz session could not be loaded", 500);
    return json({
      sessionId: session.id,
      startedAt: session.started_at,
      expiresAt: session.expires_at,
      updatedAt: session.updated_at || session.started_at,
      answers: session.answers || {},
      questions: sessionQuestions,
      expired: Boolean(session.expires_at && now >= new Date(session.expires_at)),
      quizId: quiz.id,
    });
  }

  if (action === "save_draft") {
    if (isAdmin || profile.role !== "tutor") return fail("Tutor access required", 403);
    if (!body.sessionId || !body.quizId) return fail("Quiz session is required");
    const { data: session } = await db.from("learning_quiz_sessions").select("id,quiz_id,tutor_id,consumed_at,expires_at")
      .eq("id", body.sessionId).eq("quiz_id", body.quizId).eq("tutor_id", profile.id).maybeSingle();
    if (!session || session.consumed_at) return fail("Quiz session is no longer active", 409);
    if (session.expires_at && new Date() >= new Date(session.expires_at)) return fail("Quiz time has expired", 409);
    const validIds = new Set(Array.isArray(session.question_ids) ? session.question_ids : []);
    const answers = cleanAnswers(body.answers || {}, validIds);
    const updatedAt = new Date().toISOString();
    const { error } = await db.from("learning_quiz_sessions").update({ answers, updated_at: updatedAt }).eq("id", session.id);
    if (error) return fail("Could not sync quiz draft: " + error.message, 500);
    await syncState(body.quizId, profile.id, "draft_updated");
    return json({ success: true, savedAt: updatedAt });
  }

  if (action === "submit_attempt") {
    if (isAdmin || profile.role !== "tutor") return fail("Tutor access required", 403);
    if (!body.quizId || !body.sessionId) return fail("Quiz session is required");
    const { data: session, error: sessionError } = await db.from("learning_quiz_sessions").select("*")
      .eq("id", body.sessionId).eq("quiz_id", body.quizId).eq("tutor_id", profile.id).maybeSingle();
    if (sessionError || !session) return fail("Quiz session is invalid", 409);
    const { data: existingAttempt } = await db.from("learning_quiz_attempts").select("*").eq("session_id", session.id).maybeSingle();
    if (existingAttempt) {
      await db.from("learning_quiz_sessions").update({ consumed_at: existingAttempt.completed_at }).eq("id", session.id);
      await syncState(existingAttempt.quiz_id, existingAttempt.tutor_id, "attempt_submitted", existingAttempt.id);
      const { data: existingQuiz } = await db.from("learning_quizzes").select("title,total_points").eq("id", existingAttempt.quiz_id).maybeSingle();
      const response: any = { ...existingAttempt, quiz_title: existingQuiz?.title || "Quiz" };
      if (existingAttempt.results_released) {
        const keys = await fetchAnswerKeys(existingAttempt.quiz_id);
        const keyMap = new Map(keys.map((k: any) => [k.question_id, k]));
        for (const [qid, grade] of Object.entries(existingAttempt.question_grades || {})) {
          const key: any = keyMap.get(qid) || {};
          response.question_grades[qid] = { ...(grade as any), correct_answer: key.correct_answer, expected_answer: key.expected_answer };
        }
      } else {
        response.question_grades = {};
        response.score = 0; response.total_possible = Number(existingQuiz?.total_points || existingAttempt.total_possible);
        response.percentage = 0; response.passed = false;
      }
      return json(response);
    }
    if (session.consumed_at) return fail("Quiz session has already been submitted", 409);

    const { data: quiz, error: quizError } = await db.from("learning_quizzes").select("*").eq("id", body.quizId).maybeSingle();
    if (quizError || !quiz || quiz.status !== "published") return fail("Quiz is no longer available", 404);
    const timing = quiz.timing_settings || {};
    const now = new Date();
    const closesAt = timing.closes_at ? new Date(timing.closes_at) : (quiz.due_date ? new Date(quiz.due_date) : null);
    const isLate = Boolean(closesAt && now > closesAt);
    if (isLate && !timing.allow_late_submissions) return fail("The quiz deadline has passed", 409);
    const timeExpired = Boolean(session.expires_at && now >= new Date(session.expires_at));
    const { count, error: countError } = await db.from("learning_quiz_attempts").select("id", { count: "exact", head: true })
      .eq("quiz_id", quiz.id).eq("tutor_id", profile.id);
    if (countError) return fail("Could not verify attempt limit", 500);
    const maxAttempts = timing.allow_resubmission === false ? 1 : Number(timing.max_attempts ?? 1);
    if (maxAttempts > 0 && (count || 0) >= maxAttempts) return fail("Maximum quiz attempts reached", 409);

    let questionIds = Array.isArray(session.question_ids) ? session.question_ids : [];
    if (!questionIds.length) {
      const activeQuestions = await fetchQuestions(quiz.id);
      questionIds = activeQuestions.map((q: any) => q.id);
      await db.from("learning_quiz_sessions").update({ question_ids: questionIds }).eq("id", session.id);
    }
    if (!questionIds.length) return fail("This quiz session has no saved question version", 409);
    const [{ data: questions, error: questionsError }, keys] = await Promise.all([
      db.from("learning_quiz_questions").select("*").in("id", questionIds).order("created_at", { ascending: true }),
      fetchAnswerKeys(quiz.id),
    ]);
    if (questionsError || !questions?.length) return fail("The saved quiz question version could not be loaded", 500);
    const keyMap = new Map(keys.map((k: any) => [k.question_id, k]));
    const answers = cleanAnswers(body.answers || session.answers || {}, new Set(questions.map((q: any) => q.id)));
    let totalScore = 0;
    let totalPossible = 0;
    let needsManual = false;
    const grades: Record<string, any> = {};
    for (const q of questions) {
      const key: any = keyMap.get(q.id) || {};
      const maxPoints = Number(q.points || 10);
      const answer = answers[q.id];
      totalPossible += maxPoints;
      const isObjective = q.section === "mcq" || q.question_type === "multiple_choice" || q.question_type === "true_false";
      if (isObjective) {
        const correct = String(answer ?? "") === String(key.correct_answer ?? "");
        const awarded = correct ? maxPoints : 0;
        totalScore += awarded;
        grades[q.id] = {
          question_id: q.id, question_text: q.question_text, section: "mcq", user_answer: answer,
          max_points: maxPoints, points_awarded: awarded, is_correct: correct, is_manual_review_needed: false,
        };
      } else if ((q.marking_method || "manual") === "automatic") {
        const result = scoreAutomaticText(answer, key, maxPoints);
        totalScore += result.points;
        grades[q.id] = {
          question_id: q.id, question_text: q.question_text, section: "subjective", marking_method: "automatic",
          user_answer: answer, keywords_matched: result.matched, max_points: maxPoints,
          points_awarded: result.points, is_correct: result.points === maxPoints, is_manual_review_needed: false,
        };
      } else {
        needsManual = true;
        grades[q.id] = {
          question_id: q.id, question_text: q.question_text, section: "subjective", marking_method: "manual",
          user_answer: answer, max_points: maxPoints, points_awarded: 0, is_manual_review_needed: true,
        };
      }
    }
    const percentage = totalPossible > 0 ? Math.round((totalScore / totalPossible) * 100) : 0;
    const passed = percentage >= Number(quiz.passing_score || 70);
    const releasePolicy = timing.result_release_policy || "immediate";
    const resultsReleased = !needsManual && (releasePolicy === "immediate" || (releasePolicy === "after_close" && Boolean(closesAt && now >= closesAt)));
    const status = timeExpired ? "time_expired" : (isLate ? "submitted_late" : (needsManual ? "awaiting_grading" : "graded"));
    const attemptId = "att-" + crypto.randomUUID();
    const attemptNumber = (count || 0) + 1;
    const attemptRow = {
      id: attemptId, session_id: session.id, quiz_id: quiz.id, tutor_id: profile.id, tutor_name: profile.full_name || "Tutor",
      cell_id: profile.cell_id, cell_name: profile.cell_name, attempt_number: attemptNumber,
      answers, question_grades: grades, score: totalScore, total_possible: totalPossible, percentage, passed,
      started_at: session.started_at, completed_at: now.toISOString(), status,
      grading_status: needsManual ? "awaiting_grading" : "graded", results_released: resultsReleased,
    };
    const { error: insertError } = await db.from("learning_quiz_attempts").insert(attemptRow);
    if (insertError) return fail("Could not submit quiz: " + insertError.message, 500);
    await db.from("learning_quiz_sessions").update({ consumed_at: now.toISOString() }).eq("id", session.id);
    await syncState(quiz.id, profile.id, "attempt_submitted", attemptId);
    const response: any = { ...attemptRow, quiz_title: quiz.title };
    if (resultsReleased) {
      for (const [qid, grade] of Object.entries(grades)) {
        const key: any = keyMap.get(qid) || {};
        response.question_grades[qid] = {
          ...grade, correct_answer: key.correct_answer, expected_answer: key.expected_answer,
        };
      }
    } else {
      response.question_grades = {};
      response.score = 0; response.total_possible = Number(quiz.total_points || totalPossible);
      response.percentage = 0; response.passed = false;
      response.status = needsManual ? "awaiting_grading" : "awaiting_results";
    }
    return json(response);
  }

  if (action === "get_attempts") {
    if (!isAdmin && profile.role !== "tutor") return fail("Tutor access required", 403);

    // Release automatically graded results once an "after_close" quiz reaches its close time.
    const { data: closingQuizzes } = await db.from("learning_quizzes").select("id,timing_settings").in("status", ["published", "archived"]);
    for (const closingQuiz of closingQuizzes || []) {
      const timing = closingQuiz.timing_settings || {};
      const closesAt = timing.closes_at ? new Date(timing.closes_at) : null;
      if (timing.result_release_policy !== "after_close" || !closesAt || new Date() < closesAt) continue;
      const { data: dueAttempts } = await db.from("learning_quiz_attempts")
        .update({ results_released: true })
        .eq("quiz_id", closingQuiz.id).eq("grading_status", "graded").eq("results_released", false)
        .select("id,tutor_id");
      for (const dueAttempt of dueAttempts || []) {
        await syncState(closingQuiz.id, dueAttempt.tutor_id, "results_released", dueAttempt.id);
      }
      await db.from("learning_quizzes").update({ results_released: true }).eq("id", closingQuiz.id);
    }

    let query = db.from("learning_quiz_attempts").select("*").order("completed_at", { ascending: false });
    if (!isAdmin) query = query.eq("tutor_id", profile.id);
    else if (body.tutorId) query = query.eq("tutor_id", body.tutorId);
    if (body.quizId) query = query.eq("quiz_id", body.quizId);
    const { data: attempts, error } = await query;
    if (error) return fail("Could not load quiz attempts: " + error.message, 500);
    const rows = attempts || [];
    const quizIds = [...new Set(rows.map((a: any) => a.quiz_id))];
    const keyMap = new Map<string, any>();
    if (quizIds.length) {
      const [{ data: questions }, { data: keys }, { data: quizzes }] = await Promise.all([
        db.from("learning_quiz_questions").select("*").in("quiz_id", quizIds),
        db.from("learning_quiz_answer_keys").select("*").in("quiz_id", quizIds),
        db.from("learning_quizzes").select("id,title").in("id", quizIds),
      ]);
      for (const k of keys || []) keyMap.set(k.question_id, k);
      const titleMap = new Map((quizzes || []).map((q: any) => [q.id, q.title]));
      return json(rows.map((a: any) => {
        const released = isAdmin || Boolean(a.results_released);
        const details: Record<string, any> = {};
        if (released) {
          for (const [qid, grade] of Object.entries(a.question_grades || {})) {
            const key: any = keyMap.get(qid) || {};
            details[qid] = { ...(grade as any), correct_answer: key.correct_answer, expected_answer: key.expected_answer };
          }
        }
        return {
          ...a, quiz_title: titleMap.get(a.quiz_id) || "Quiz",
          status: released ? a.status : (a.grading_status === "awaiting_grading" ? "awaiting_grading" : "awaiting_results"),
          question_grades: released ? (isAdmin ? Object.fromEntries(Object.entries(a.question_grades || {}).map(([qid, grade]) => {
            const key: any = keyMap.get(qid) || {};
            return [qid, { ...(grade as any), correct_answer: key.correct_answer, expected_answer: key.expected_answer }];
          })) : details) : {},
          score: released ? a.score : 0,
          total_possible: released ? a.total_possible : Number((rows.find((x: any) => x.id === a.id)?.total_possible) || 0),
          percentage: released ? a.percentage : 0,
          passed: released ? a.passed : false,
          feedback: released ? a.feedback : null,
          graded_by: released ? a.graded_by : null,
          graded_at: released ? a.graded_at : null,
        };
      }));
    }
    return json(rows.map((a: any) => ({
      ...a,
      status: isAdmin || a.results_released ? a.status : (a.grading_status === "awaiting_grading" ? "awaiting_grading" : "awaiting_results"),
      question_grades: isAdmin || a.results_released ? a.question_grades : {},
      score: isAdmin || a.results_released ? a.score : 0,
      percentage: isAdmin || a.results_released ? a.percentage : 0,
      passed: isAdmin || a.results_released ? a.passed : false,
      feedback: isAdmin || a.results_released ? a.feedback : null,
    })));
  }

  if (action === "grade_attempt") {
    const denied = requireAdmin(); if (denied) return denied;
    if (!body.attemptId || !body.questionGrades) return fail("Attempt and grading details are required");
    const { data: attempt, error: attemptError } = await db.from("learning_quiz_attempts").select("*").eq("id", body.attemptId).maybeSingle();
    if (attemptError || !attempt) return fail("Quiz attempt not found", 404);
    const [questions, keys] = await Promise.all([fetchQuestions(attempt.quiz_id), fetchAnswerKeys(attempt.quiz_id)]);
    const keyMap = new Map(keys.map((k: any) => [k.question_id, k]));
    const grades: Record<string, any> = {};
    let score = 0, total = 0;
    for (const q of questions) {
      const submitted = body.questionGrades[q.id] || {};
      const maxPoints = Number(q.points || 10);
      const awarded = Math.max(0, Math.min(maxPoints, Number(submitted.points_awarded || 0)));
      total += maxPoints; score += awarded;
      const grade: any = {
        question_id: q.id, question_text: q.question_text, section: q.section,
        marking_method: q.marking_method, user_answer: (attempt.answers || {})[q.id],
        max_points: maxPoints, points_awarded: awarded,
        is_correct: awarded === maxPoints, is_manual_review_needed: false,
        feedback: String(submitted.feedback || ""),
      };
      if (body.releaseResults) {
        const key: any = keyMap.get(q.id) || {};
        grade.correct_answer = key.correct_answer;
        grade.expected_answer = key.expected_answer;
      }
      grades[q.id] = grade;
    }
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    const { data: previousAuditState } = await db.from("learning_quiz_attempts")
      .select("score,total_possible,feedback").eq("id", attempt.id).maybeSingle();
    const nextFeedback = String(body.feedback || "");
    const auditAction = attempt.grading_status === "graded" ? "score_corrected" : "graded";
    const { error: updateError } = await db.from("learning_quiz_attempts").update({
      question_grades: grades, score, total_possible: total, percentage,
      passed: percentage >= Number((await db.from("learning_quizzes").select("passing_score").eq("id", attempt.quiz_id).single()).data?.passing_score || 70),
      status: "graded", grading_status: "graded", results_released: Boolean(body.releaseResults), released_at: body.releaseResults ? new Date().toISOString() : null,
      feedback: nextFeedback, graded_by: profile.full_name || profile.id, graded_at: new Date().toISOString(),
    }).eq("id", attempt.id);
    if (updateError) return fail("Could not save grading: " + updateError.message, 500);
    const { error: auditError } = await db.from("learning_quiz_result_audit").insert({
      quiz_id: attempt.quiz_id, attempt_id: attempt.id, tutor_id: attempt.tutor_id, changed_by: profile.id,
      action: auditAction, previous_score: previousAuditState?.score ?? null, new_score: score,
      previous_total: previousAuditState?.total_possible ?? null, new_total: total,
      previous_feedback: previousAuditState?.feedback ?? null, new_feedback: nextFeedback,
      details: { released: Boolean(body.releaseResults), question_count: questions.length },
    });
    if (auditError) {
      console.error("Quiz result audit write failed; reverting the grading update:", auditError.message);
      const { error: rollbackError } = await db.from("learning_quiz_attempts").update({
        question_grades: attempt.question_grades, score: attempt.score, total_possible: attempt.total_possible,
        percentage: attempt.percentage, passed: attempt.passed, status: attempt.status,
        grading_status: attempt.grading_status, results_released: attempt.results_released,
        released_at: attempt.released_at, feedback: attempt.feedback, graded_by: attempt.graded_by,
        graded_at: attempt.graded_at,
      }).eq("id", attempt.id);
      if (rollbackError) console.error("Quiz grading rollback also failed:", rollbackError.message);
      return fail("The score was not saved because its audit record could not be written. Please retry.", 500);
    }
    await syncState(attempt.quiz_id, attempt.tutor_id, body.releaseResults ? "results_released" : "graded", attempt.id);
    return json({ success: true });
  }

  if (action === "release_all" || action === "release_results") {
    const denied = requireAdmin(); if (denied) return denied;
    if (action === "release_all" && !body.quizId) return fail("Quiz ID is required");
    const attemptIds = Array.isArray(body.attemptIds) ? body.attemptIds.map((id: unknown) => String(id)) : [];
    const cellIds = Array.isArray(body.cellIds) ? body.cellIds.map((id: unknown) => String(id)) : [];
    let query = db.from("learning_quiz_attempts").select("id,quiz_id,tutor_id,cell_id,score,total_possible,feedback")
      .eq("grading_status", "graded").eq("results_released", false);
    if (body.quizId) query = query.eq("quiz_id", body.quizId);
    if (attemptIds.length) query = query.in("id", attemptIds);
    if (cellIds.length) query = query.in("cell_id", cellIds);
    if (action === "release_results" && !body.quizId && !attemptIds.length && !cellIds.length) {
      return fail("Choose a quiz, one or more attempts, or target cells.");
    }
    const { data: attempts, error } = await query;
    if (error) return fail("Could not load quiz attempts", 500);
    for (const attempt of attempts || []) {
      const { error: updateError } = await db.from("learning_quiz_attempts")
        .update({ results_released: true, released_at: new Date().toISOString() }).eq("id", attempt.id);
      if (updateError) return fail("Could not release quiz results", 500);
      const { error: auditError } = await db.from("learning_quiz_result_audit").insert({
        quiz_id: attempt.quiz_id, attempt_id: attempt.id, tutor_id: attempt.tutor_id, changed_by: profile.id,
        action: "released", previous_score: attempt.score, new_score: attempt.score,
        previous_total: attempt.total_possible, new_total: attempt.total_possible,
        previous_feedback: attempt.feedback, new_feedback: attempt.feedback,
        details: { release_scope: attemptIds.length ? "individual" : cellIds.length ? "selected_cells" : "quiz" },
      });
      if (auditError) {
        console.error("Quiz release audit write failed; reverting publication:", auditError.message);
        const { error: rollbackError } = await db.from("learning_quiz_attempts")
          .update({ results_released: false, released_at: null }).eq("id", attempt.id);
        if (rollbackError) console.error("Quiz release rollback also failed:", rollbackError.message);
        return fail("The result was not released because its audit record could not be written. Please retry.", 500);
      }
      await syncState(attempt.quiz_id, attempt.tutor_id, "results_released", attempt.id);
    }
    if (body.quizId && !cellIds.length && !attemptIds.length) {
      await db.from("learning_quizzes").update({ results_released: true }).eq("id", body.quizId);
    }
    return json({ success: true, released: (attempts || []).length, recipients: (attempts || []).map((a: any) => a.tutor_id) });
  }

  if (action === "get_result_audit") {
    const denied = requireAdmin(); if (denied) return denied;
    const { data: auditRows, error: auditReadError } = await db.from("learning_quiz_result_audit")
      .select("id,quiz_id,attempt_id,tutor_id,changed_by,action,previous_score,new_score,previous_total,new_total,previous_feedback,new_feedback,details,created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    if (auditReadError) return fail("Could not load quiz result audit history", 500);
    const rows = auditRows || [];
    const profileIds = [...new Set(rows.flatMap((row: any) => [row.tutor_id, row.changed_by]).filter(Boolean))];
    const quizIds = [...new Set(rows.map((row: any) => row.quiz_id).filter(Boolean))];
    const [profilesResult, quizzesResult] = await Promise.all([
      profileIds.length ? db.from("profiles").select("id,full_name").in("id", profileIds) : Promise.resolve({ data: [] }),
      quizIds.length ? db.from("learning_quizzes").select("id,title").in("id", quizIds) : Promise.resolve({ data: [] }),
    ]);
    const names = new Map((profilesResult.data || []).map((item: any) => [item.id, item.full_name || item.id]));
    const titles = new Map((quizzesResult.data || []).map((item: any) => [item.id, item.title || item.id]));
    return json(rows.map((row: any) => ({
      ...row,
      quiz_title: titles.get(row.quiz_id) || row.quiz_id,
      tutor_name: names.get(row.tutor_id) || row.tutor_id || "Unknown tutor",
      changed_by_name: names.get(row.changed_by) || row.changed_by || "System",
    })));
  }

  if (action === "get_community_analytics") {
    if (!isAdmin && profile.role !== "tutor") return fail("Tutor access required", 403);
    const { data: attempts, error } = await db.from("learning_quiz_attempts")
      .select("quiz_id,cell_id,cell_name,tutor_id,score,total_possible,percentage,completed_at,results_released,grading_status")
      .not("completed_at", "is", null);
    if (error) return fail("Could not load community quiz analytics", 500);
    const rows = attempts || [];
    const releasedRows = rows.filter((a: any) => a.results_released && a.grading_status === 'graded');
    const quizIds = [...new Set(rows.map((a: any) => a.quiz_id))];
    const { data: quizRows } = quizIds.length
      ? await db.from("learning_quizzes").select("id,title,passing_score,audience_scope,target_cell_ids").in("id", quizIds)
      : { data: [] as any[] };
    const titleMap = new Map((quizRows || []).map((q: any) => [q.id, q]));
    const { data: activeTutors } = await db.from("profiles").select("id,cell_id")
      .eq("role", "tutor").eq("is_active", true);
    const aggregate = (scoreItems: any[], participationItems: any[] = scoreItems) => {
      const scores = scoreItems.map((a: any) => Number(a.percentage || 0));
      const marks = scoreItems.reduce((sum: number, a: any) => sum + Number(a.score || 0), 0);
      const possible = scoreItems.reduce((sum: number, a: any) => sum + Number(a.total_possible || 0), 0);
      const passCount = scoreItems.filter((a: any) => {
        const quiz: any = titleMap.get(a.quiz_id);
        return Number(a.percentage || 0) >= Number(quiz?.passing_score ?? 70);
      }).length;
      return {
        participants: new Set(participationItems.map((a: any) => a.tutor_id)).size,
        releasedParticipants: new Set(scoreItems.map((a: any) => a.tutor_id)).size,
        completedAttempts: participationItems.length,
        releasedResultsCount: scoreItems.length,
        averageScore: scores.length ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) : 0,
        highestScore: scores.length ? Math.max(...scores) : 0,
        lowestScore: scores.length ? Math.min(...scores) : 0,
        passRate: scoreItems.length ? Math.round(passCount / scoreItems.length * 100) : 0,
        marksAccumulated: marks, marksPossible: possible,
      };
    };
    const byQuiz = quizIds.map((id: string) => {
      const items = rows.filter((a: any) => a.quiz_id === id);
      const releasedItems = releasedRows.filter((a: any) => a.quiz_id === id);
      const quiz: any = titleMap.get(id);
      const eligibleParticipants = quiz?.audience_scope === "selected_cells"
        ? (activeTutors || []).filter((t: any) => (quiz.target_cell_ids || []).includes(t.cell_id)).length
        : (activeTutors || []).length;
      const latestCompletedAt = items.map((a: any) => a.completed_at).sort().pop() || null;
      const stats = aggregate(releasedItems, items);
      return {
        quizId: id, title: quiz?.title || "Quiz", ...stats,
        eligibleParticipants,
        completionRate: eligibleParticipants ? Math.round(stats.participants / eligibleParticipants * 100) : 0,
        latestCompletedAt,
      };
    }).sort((a: any, b: any) => String(a.latestCompletedAt || "").localeCompare(String(b.latestCompletedAt || "")));
    const cellNames = [...new Set(rows.map((a: any) => a.cell_name || "Unassigned"))];
    const byCell = cellNames.map((cell: string) => {
      const cellRows = rows.filter((a: any) => (a.cell_name || "Unassigned") === cell);
      const releasedCellRows = releasedRows.filter((a: any) => (a.cell_name || "Unassigned") === cell);
      return { cellName: cell, ...aggregate(releasedCellRows, cellRows) };
    }).filter((cell: any) => cell.releasedParticipants >= 3);
    const distribution = [
      { band: "0–49%", count: releasedRows.filter((a: any) => Number(a.percentage) < 50).length },
      { band: "50–69%", count: releasedRows.filter((a: any) => Number(a.percentage) >= 50 && Number(a.percentage) < 70).length },
      { band: "70–79%", count: releasedRows.filter((a: any) => Number(a.percentage) >= 70 && Number(a.percentage) < 80).length },
      { band: "80–89%", count: releasedRows.filter((a: any) => Number(a.percentage) >= 80 && Number(a.percentage) < 90).length },
      { band: "90–100%", count: releasedRows.filter((a: any) => Number(a.percentage) >= 90).length },
    ];
    return json({ ...aggregate(releasedRows, rows), byQuiz, byCell, distribution, generatedAt: new Date().toISOString() });
  }

  return fail("Unsupported learning quiz action", 400);
});
