'use server';

import { eq, sql } from 'drizzle-orm';
import { redirect } from '@/admin-core/_compat/redirect';
import { revalidatePath } from 'next/cache';
import { learnDb as db, learnSchema } from '@/admin-core/db/learnDb';
const { courses, courseModules, lessons, lessonVideoSources, assignments, quizzes, quizQuestions, enrollments, products, orders } = learnSchema;
import { requireAdminAction } from '@/admin-core/lib/learn/guard';
import { logLearnAudit } from '@/admin-core/lib/learn/audit';
import { getCourse, getCourseIdForLesson, ensureDefaultInstructor, syncCourseProduct, setProductStatusForCourse, getCourseDeletionStatus } from '@/admin-core/lib/learn/courses';
import { isSafeThumbnailUrl } from '@/admin-core/lib/learn/thumbnails';
import { saveUploadedFile, InvalidUploadError } from '@/admin-core/lib/media';
import { env } from '@/admin-core/lib/env';

/** Splits a newline-separated textarea into a clean string array, dropping blank lines — the storage shape for learningOutcomes/requirements. */
function parseListField(raw: FormDataEntryValue | null): string[] {
  return String(raw ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

type LessonType = 'video' | 'text' | 'pdf' | 'image' | 'code' | 'quiz' | 'assignment' | 'external_resource' | 'download';

type CourseStatus = 'draft' | 'review' | 'published' | 'archived';

function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Uploads an image file for use as a course thumbnail, reusing the same
 * validated storage path as the general media library (src/lib/media.ts)
 * — same 10MB limit, same image-type allowlist, same anti-path-traversal
 * stored filename. Returns the resulting URL as plain data (not a form
 * action/redirect): the client-side ThumbnailUrlField calls this
 * directly, then fills the existing thumbnailUrl field with the result —
 * so the rest of the create/update flow (isSafeThumbnailUrl validation,
 * storage, display) is exactly the same code path an admin-pasted
 * external URL already goes through, no special-casing needed.
 */
export async function uploadCourseThumbnail(formData: FormData): Promise<{ url: string }> {
  const admin = await requireAdminAction('courses.update');

  const file = formData.get('file');
  if (!(file instanceof File)) throw new Error('No file provided.');

  const buffer = Buffer.from(await file.arrayBuffer());
  let created;
  try {
    created = await saveUploadedFile(buffer, file.name, file.type, admin.id);
  } catch (err) {
    if (err instanceof InvalidUploadError) throw err;
    throw new Error('Upload failed.');
  }

  await logLearnAudit({ actorUserId: null, action: 'course.thumbnail_uploaded', targetType: 'media', targetId: created.id, metadata: { fileName: created.fileName, adminActorEmail: admin.email } });

  // Absolute URL, same host convention as every other admin-facing link
  // in this app (see src/lib/env.ts) — isSafeThumbnailUrl requires an
  // absolute https:// URL, and a relative /api/media/... path would fail
  // that check even though it's actually safe (self-generated, not
  // admin-entered). Building the real absolute URL here means it goes
  // through the exact same validation as any other thumbnail URL, with
  // no carve-out required.
  const url = new URL(`/admin/api/media/${created.id}`, 'https://shahidsecurity.com').toString();
  return { url };
}

export async function createCourse(formData: FormData) {
  const admin = await requireAdminAction('courses.create');

  const title = String(formData.get('title') ?? '').trim();
  if (!title) throw new Error('Title is required.');
  const instructorId = (formData.get('instructorId') as string) || (await ensureDefaultInstructor());
  const level = String(formData.get('level') ?? 'beginner') as 'beginner' | 'intermediate' | 'advanced' | 'expert';
  const thumbnailUrlInput = String(formData.get('thumbnailUrl') ?? '').trim();
  if (thumbnailUrlInput && !isSafeThumbnailUrl(thumbnailUrlInput)) throw new Error('Thumbnail must be a valid https:// image URL.');

  const id = crypto.randomUUID();
  let slug = slugify(title);
  const [existing] = await db.select({ id: courses.id }).from(courses).where(eq(courses.slug, slug));
  if (existing) slug = `${slug}-${id.slice(0, 8)}`;

  await db.transaction(async (tx) => {
    await tx.insert(courses).values({
      id,
      title,
      slug,
      shortDescription: String(formData.get('shortDescription') ?? '') || null,
      fullDescription: String(formData.get('fullDescription') ?? '') || null,
      thumbnailUrl: thumbnailUrlInput || null,
      instructorId,
      category: String(formData.get('category') ?? '').trim() || null,
      level,
      featured: formData.get('featured') === 'on',
      learningOutcomes: parseListField(formData.get('learningOutcomes')),
      requirements: parseListField(formData.get('requirements')),
      targetAudience: String(formData.get('targetAudience') ?? '').trim() || null,
      status: 'draft',
    });

    await syncCourseProduct(
      tx,
      { id, title, status: 'draft' },
      {
        priceAmount: String(formData.get('priceAmount') ?? ''),
        salePriceAmount: String(formData.get('salePriceAmount') ?? ''),
      },
    );
  });

  await logLearnAudit({ actorUserId: null, action: 'course.created', targetType: 'course', targetId: id, metadata: { title, adminActorEmail: admin.email } });
  redirect(`/dashboard/learn/courses/${id}`);
}

export async function updateCourse(id: string, formData: FormData) {
  const admin = await requireAdminAction('courses.update');

  const title = String(formData.get('title') ?? '').trim();
  if (!title) throw new Error('Title is required.');
  const instructorId = (formData.get('instructorId') as string) || null;
  const level = String(formData.get('level') ?? 'beginner') as 'beginner' | 'intermediate' | 'advanced' | 'expert';
  const thumbnailUrlInput = String(formData.get('thumbnailUrl') ?? '').trim();
  if (thumbnailUrlInput && !isSafeThumbnailUrl(thumbnailUrlInput)) throw new Error('Thumbnail must be a valid https:// image URL.');

  await db.transaction(async (tx) => {
    const [current] = await tx.select({ status: courses.status }).from(courses).where(eq(courses.id, id));
    if (!current) throw new Error('Course not found.');

    await tx
      .update(courses)
      .set({
        title,
        shortDescription: String(formData.get('shortDescription') ?? '') || null,
        fullDescription: String(formData.get('fullDescription') ?? '') || null,
        thumbnailUrl: thumbnailUrlInput || null,
        instructorId,
        category: String(formData.get('category') ?? '').trim() || null,
        level,
        featured: formData.get('featured') === 'on',
        learningOutcomes: parseListField(formData.get('learningOutcomes')),
        requirements: parseListField(formData.get('requirements')),
        targetAudience: String(formData.get('targetAudience') ?? '').trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(courses.id, id));

    await syncCourseProduct(
      tx,
      { id, title, status: current.status },
      {
        priceAmount: String(formData.get('priceAmount') ?? ''),
        salePriceAmount: String(formData.get('salePriceAmount') ?? ''),
      },
    );
  });

  await logLearnAudit({ actorUserId: null, action: 'course.updated', targetType: 'course', targetId: id, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${id}`);
}

export async function setCourseStatus(id: string, status: CourseStatus) {
  const admin = await requireAdminAction(status === 'published' ? 'courses.publish' : 'courses.update');

  await db
    .update(courses)
    .set({ status, publishedAt: status === 'published' ? new Date() : undefined, updatedAt: new Date() })
    .where(eq(courses.id, id));

  await setProductStatusForCourse(id, status === 'published' ? 'active' : 'inactive');

  await logLearnAudit({ actorUserId: null, action: `course.status_changed.${status}`, targetType: 'course', targetId: id, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${id}`);
  revalidatePath('/dashboard/learn/courses');
}

/**
 * Permanently deletes a course — only when genuinely safe to do so. See
 * getCourseDeletionStatus (lib/learn/courses.ts) for the full reasoning:
 * a course with any enrollment, or whose linked product has any order
 * history, is refused here (archive is the correct action for those —
 * `setCourseStatus(id, 'archived')` above) rather than silently failing
 * at the database's own `restrict` constraint or leaving an orphaned
 * product behind. Re-checks server-side regardless of what the UI
 * showed — a second browser tab or a stale page could otherwise race a
 * real enrollment into existing between page load and this submit.
 */
export async function deleteCourse(id: string) {
  const admin = await requireAdminAction('courses.delete');

  const course = await getCourse(id);
  if (!course) throw new Error('Course not found.');

  const status = await getCourseDeletionStatus(id);
  if (!status.canHardDelete) {
    throw new Error(
      `This course has ${status.enrollmentCount} enrollment(s) and/or ${status.orderCount} order(s) on record and cannot be permanently deleted — archive it instead to remove it from the public catalog while preserving student and payment history.`,
    );
  }

  await db.transaction(async (tx) => {
    // Re-check inside the transaction too: closes the race window between
    // the check above and this delete (e.g. a free-enrollment completing
    // in the moment between them) rather than just reducing it.
    const [raceCheckRow] = await tx.select({ count: sql<number>`count(*)` }).from(enrollments).where(eq(enrollments.courseId, id));
    if (Number(raceCheckRow?.count ?? 0) > 0) {
      throw new Error('A student enrolled in this course just now — refresh and archive it instead of deleting.');
    }

    const [product] = await tx.select({ id: products.id }).from(products).where(eq(products.courseId, id));
    if (product) {
      const [orderRaceRow] = await tx.select({ count: sql<number>`count(*)` }).from(orders).where(eq(orders.productId, product.id));
      if (Number(orderRaceRow?.count ?? 0) > 0) {
        throw new Error('An order was just placed for this course — refresh and archive it instead of deleting.');
      }
      // prices.productId cascades automatically on product delete (see
      // db/schema/learn/commerce.ts) — deleting the product alone is
      // enough, and this is the one path allowed to delete a course
      // product at all, specifically because it's been confirmed above
      // to have zero order history to lose.
      await tx.delete(products).where(eq(products.id, product.id));
    }

    // course_modules/lessons/lesson_video_sources all cascade from this
    // (see db/schema/learn/courses.ts) — nothing else to delete by hand.
    await tx.delete(courses).where(eq(courses.id, id));
  });

  await logLearnAudit({ actorUserId: null, action: 'course.deleted', targetType: 'course', targetId: id, metadata: { title: course.title, adminActorEmail: admin.email } });
  revalidatePath('/dashboard/learn/courses');
}

// --- Modules ---------------------------------------------------------

export async function createModule(courseId: string, formData: FormData) {
  const admin = await requireAdminAction('courses.update');
  const title = String(formData.get('title') ?? '').trim();
  if (!title) throw new Error('Title is required.');

  const [{ count } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(courseModules)
    .where(eq(courseModules.courseId, courseId));

  const id = crypto.randomUUID();
  await db.insert(courseModules).values({ id, courseId, title, sortOrder: Number(count) });

  await logLearnAudit({ actorUserId: null, action: 'course_module.created', targetType: 'course_module', targetId: id, metadata: { courseId, adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}`);
}

export async function updateModule(courseId: string, moduleId: string, formData: FormData) {
  const admin = await requireAdminAction('courses.update');
  const title = String(formData.get('title') ?? '').trim();
  if (!title) throw new Error('Title is required.');

  await db.update(courseModules).set({ title }).where(eq(courseModules.id, moduleId));
  await logLearnAudit({ actorUserId: null, action: 'course_module.updated', targetType: 'course_module', targetId: moduleId, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}`);
}

export async function deleteModule(courseId: string, moduleId: string) {
  const admin = await requireAdminAction('courses.update');
  await db.delete(courseModules).where(eq(courseModules.id, moduleId));
  await logLearnAudit({ actorUserId: null, action: 'course_module.deleted', targetType: 'course_module', targetId: moduleId, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}`);
}

// --- Lessons ---------------------------------------------------------

export async function createLesson(courseId: string, moduleId: string, formData: FormData) {
  const admin = await requireAdminAction('courses.update');
  const title = String(formData.get('title') ?? '').trim();
  const type = String(formData.get('type') ?? 'text') as LessonType;
  if (!title) throw new Error('Title is required.');

  const [{ count } = { count: 0 }] = await db.select({ count: sql<number>`count(*)` }).from(lessons).where(eq(lessons.moduleId, moduleId));

  const id = crypto.randomUUID();
  await db.insert(lessons).values({
    id,
    moduleId,
    title,
    type,
    isFreePreview: formData.get('isFreePreview') === 'on',
    sortOrder: Number(count),
  });

  await logLearnAudit({ actorUserId: null, action: 'lesson.created', targetType: 'lesson', targetId: id, metadata: { courseId, moduleId, type, adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}`);
  redirect(`/dashboard/learn/courses/${courseId}/lessons/${id}`);
}

export async function deleteLesson(courseId: string, lessonId: string) {
  const admin = await requireAdminAction('courses.update');
  await db.delete(lessons).where(eq(lessons.id, lessonId));
  await logLearnAudit({ actorUserId: null, action: 'lesson.deleted', targetType: 'lesson', targetId: lessonId, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}`);
}

/** Handles every lesson type's content in one action — which fields matter depends on `type`, everything else is ignored. */
export async function updateLessonContent(lessonId: string, formData: FormData) {
  const admin = await requireAdminAction('courses.update');
  const courseId = await getCourseIdForLesson(lessonId);
  if (!courseId) throw new Error('Lesson not found.');

  const title = String(formData.get('title') ?? '').trim();
  const type = String(formData.get('type') ?? 'text') as LessonType;
  const isFreePreview = formData.get('isFreePreview') === 'on';
  if (!title) throw new Error('Title is required.');

  let content: Record<string, unknown> | null = null;

  switch (type) {
    case 'text':
      content = { body: String(formData.get('body') ?? '') };
      break;
    case 'pdf':
    case 'download':
    case 'external_resource':
    case 'image':
      content = { url: String(formData.get('url') ?? '') };
      break;
    case 'code':
      content = { code: String(formData.get('code') ?? ''), language: String(formData.get('language') ?? '') };
      break;
    case 'video':
    case 'quiz':
    case 'assignment':
      content = null; // stored in a dedicated table below
      break;
  }

  await db.update(lessons).set({ title, type, isFreePreview, content }).where(eq(lessons.id, lessonId));

  if (type === 'video') {
    const provider = String(formData.get('provider') ?? 'other') as 'youtube_unlisted' | 'vimeo' | 'cloud_storage' | 'other';
    const providerReference = String(formData.get('providerReference') ?? '');
    const [existing] = await db.select({ id: lessonVideoSources.id }).from(lessonVideoSources).where(eq(lessonVideoSources.lessonId, lessonId));
    if (existing) {
      await db.update(lessonVideoSources).set({ provider, providerReference }).where(eq(lessonVideoSources.id, existing.id));
    } else {
      await db.insert(lessonVideoSources).values({ id: crypto.randomUUID(), lessonId, provider, providerReference });
    }
  }

  if (type === 'assignment') {
    const instructions = String(formData.get('instructions') ?? '');
    const submissionType = String(formData.get('submissionType') ?? 'text') as 'text' | 'file_upload' | 'external_link';
    const [existing] = await db.select({ id: assignments.id }).from(assignments).where(eq(assignments.lessonId, lessonId));
    if (existing) {
      await db.update(assignments).set({ instructions, submissionType }).where(eq(assignments.id, existing.id));
    } else {
      await db.insert(assignments).values({ id: crypto.randomUUID(), lessonId, instructions, submissionType });
    }
  }

  await logLearnAudit({ actorUserId: null, action: 'lesson.content_updated', targetType: 'lesson', targetId: lessonId, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}/lessons/${lessonId}`);
  revalidatePath(`/dashboard/learn/courses/${courseId}`);
}

// --- Quizzes -----------------------------------------------------------

export async function upsertQuiz(lessonId: string, formData: FormData) {
  const admin = await requireAdminAction('courses.update');
  const courseId = await getCourseIdForLesson(lessonId);
  if (!courseId) throw new Error('Lesson not found.');

  const passingPercentageRaw = Number(formData.get('passingPercentage'));
  const passingPercentage = Number.isFinite(passingPercentageRaw) ? passingPercentageRaw : 70;
  const maxAttemptsRaw = String(formData.get('maxAttempts') ?? '').trim();
  const maxAttemptsParsed = maxAttemptsRaw ? Number(maxAttemptsRaw) : null;
  const maxAttempts = maxAttemptsParsed !== null && Number.isFinite(maxAttemptsParsed) ? maxAttemptsParsed : null;

  const [existing] = await db.select({ id: quizzes.id }).from(quizzes).where(eq(quizzes.lessonId, lessonId));
  if (existing) {
    await db.update(quizzes).set({ passingPercentage, maxAttempts }).where(eq(quizzes.id, existing.id));
  } else {
    await db.insert(quizzes).values({ id: crypto.randomUUID(), lessonId, passingPercentage, maxAttempts });
  }

  await logLearnAudit({ actorUserId: null, action: 'quiz.upserted', targetType: 'lesson', targetId: lessonId, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}/lessons/${lessonId}`);
}

export async function addQuizQuestion(quizId: string, lessonId: string, formData: FormData) {
  const admin = await requireAdminAction('courses.update');
  const courseId = await getCourseIdForLesson(lessonId);
  if (!courseId) throw new Error('Lesson not found.');

  const type = String(formData.get('type') ?? 'multiple_choice') as 'multiple_choice' | 'multiple_answer' | 'true_false' | 'short_answer';
  const prompt = String(formData.get('prompt') ?? '').trim();
  if (!prompt) throw new Error('Prompt is required.');

  let options: string[] | null = null;
  let correctAnswer: unknown = null;

  if (type === 'multiple_choice' || type === 'multiple_answer') {
    options = String(formData.get('options') ?? '')
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);
    const correctRaw = String(formData.get('correctAnswer') ?? '');
    correctAnswer = type === 'multiple_answer' ? correctRaw.split(',').map((s) => s.trim()).filter(Boolean) : correctRaw.trim();
  } else if (type === 'true_false') {
    correctAnswer = formData.get('correctAnswer') === 'true';
  } else {
    correctAnswer = String(formData.get('correctAnswer') ?? '').trim();
  }

  const [{ count } = { count: 0 }] = await db.select({ count: sql<number>`count(*)` }).from(quizQuestions).where(eq(quizQuestions.quizId, quizId));

  const id = crypto.randomUUID();
  await db.insert(quizQuestions).values({
    id,
    quizId,
    type,
    prompt,
    options,
    correctAnswer,
    explanation: String(formData.get('explanation') ?? '') || null,
    sortOrder: Number(count),
  });

  await logLearnAudit({ actorUserId: null, action: 'quiz_question.created', targetType: 'quiz_question', targetId: id, metadata: { adminActorEmail: admin.email } });
  revalidatePath(`/dashboard/learn/courses/${courseId}/lessons/${lessonId}`);
}

export async function deleteQuizQuestion(lessonId: string, questionId: string) {
  const admin = await requireAdminAction('courses.update');
  const courseId = await getCourseIdForLesson(lessonId);
  await db.delete(quizQuestions).where(eq(quizQuestions.id, questionId));
  await logLearnAudit({ actorUserId: null, action: 'quiz_question.deleted', targetType: 'quiz_question', targetId: questionId, metadata: { adminActorEmail: admin.email } });
  if (courseId) revalidatePath(`/dashboard/learn/courses/${courseId}/lessons/${lessonId}`);
}
