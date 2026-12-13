import { ExamPrepSlot, ExamPrioritizedTopic, RecoverySuggestion, Topic } from '../../shared/types';
import { addDaysLocal, diffDaysLocal, toLocalDateString } from '../../shared/dateUtils';
import { StudyRepository } from '../db/repositories/studyRepo';

const PRIORITY_WEIGHT: Record<Topic['priority'], number> = {
  critical: 40,
  high: 28,
  medium: 16,
  low: 8,
};

export class RecoveryAndExamPlanner {
  constructor(private readonly studyRepo: StudyRepository) {}

  /**
   * Finds missed/overdue topics and distributes them into upcoming days without exceeding daily capacity.
   */
  generateRecoveryPlan(
    dailyCapacityMinutes: number,
    today: string = toLocalDateString()
  ): RecoverySuggestion[] {
    this.studyRepo.markPastUnfinishedPlansAsMissed(today);
    const allTopics = this.studyRepo.listTopics(undefined, today);

    const candidateTopics = allTopics.filter((t) => {
      if (t.status === 'completed') return false;
      const pastDeadline = Boolean(t.deadlineDate && t.deadlineDate < today);
      const pastPlanned = Boolean(t.plannedDate && t.plannedDate < today);
      return pastDeadline || pastPlanned;
    });

    if (candidateTopics.length === 0) return [];

    // Sort highest urgency first (priority + overdue severity)
    candidateTopics.sort((a, b) => {
      const aScore = PRIORITY_WEIGHT[a.priority] + (a.deadlineDate && a.deadlineDate < today ? 25 : 0);
      const bScore = PRIORITY_WEIGHT[b.priority] + (b.deadlineDate && b.deadlineDate < today ? 25 : 0);
      return bScore - aScore;
    });

    // Track already allocated minutes across the next 14 days
    const horizonEnd = addDaysLocal(today, 14);
    const existingPlans = this.studyRepo.listStudyPlansForRange(today, horizonEnd);
    const loadByDay = new Map<string, number>();
    for (let i = 0; i <= 14; i++) {
      loadByDay.set(addDaysLocal(today, i), 0);
    }
    for (const plan of existingPlans) {
      if (plan.topicStatus !== 'completed') {
        loadByDay.set(plan.scheduledDate, (loadByDay.get(plan.scheduledDate) ?? 0) + plan.plannedMinutes);
      }
    }

    const suggestions: RecoverySuggestion[] = [];
    for (const topic of candidateTopics) {
      const neededMinutes = Math.max(15, topic.estimatedMinutes - topic.actualMinutes);
      let chosenDate = today;

      for (let i = 0; i <= 14; i++) {
        const candidateDate = addDaysLocal(today, i);
        const currentLoad = loadByDay.get(candidateDate) ?? 0;
        if (currentLoad + neededMinutes <= dailyCapacityMinutes || currentLoad === 0) {
          chosenDate = candidateDate;
          break;
        }
      }

      loadByDay.set(chosenDate, (loadByDay.get(chosenDate) ?? 0) + neededMinutes);
      const reason =
        topic.deadlineDate && topic.deadlineDate < today
          ? `Deadline passed (${topic.deadlineDate})`
          : `Missed planned slot (${topic.plannedDate})`;

      suggestions.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subjectId: topic.subjectId,
        subjectName: topic.subjectName ?? 'Subject',
        subjectColor: topic.subjectColor ?? '#7C5CFC',
        priority: topic.priority,
        originalDate: topic.plannedDate ?? topic.deadlineDate,
        suggestedDate: chosenDate,
        plannedMinutes: neededMinutes,
        reason,
      });
    }

    return suggestions;
  }

  /**
   * Ranks incomplete topics by proximity of upcoming exams for their subject + topic priority.
   */
  getExamPrioritizedTopics(today: string = toLocalDateString()): ExamPrioritizedTopic[] {
    const upcomingExams = this.studyRepo
      .listExams(today)
      .filter((e) => e.daysRemaining >= 0);

    if (upcomingExams.length === 0) return [];

    const examBySubject = new Map<number, typeof upcomingExams[number]>();
    for (const exam of upcomingExams) {
      if (!examBySubject.has(exam.subjectId)) {
        examBySubject.set(exam.subjectId, exam);
      }
    }

    const topics = this.studyRepo.listTopics(undefined, today).filter((t) => t.status !== 'completed');
    const ranked: ExamPrioritizedTopic[] = [];

    for (const topic of topics) {
      const exam = examBySubject.get(topic.subjectId);
      if (!exam) continue;

      const days = Math.max(0, exam.daysRemaining);
      const proximityBoost = Math.max(5, Math.round(120 / (days + 1)));
      const deadlineBoost = topic.deadlineDate && topic.deadlineDate <= exam.examDate ? 12 : 0;
      const urgencyScore = proximityBoost + PRIORITY_WEIGHT[topic.priority] + deadlineBoost;

      ranked.push({
        topic,
        examId: exam.id,
        examName: exam.examName,
        examDate: exam.examDate,
        daysRemaining: exam.daysRemaining,
        urgencyScore,
        reason: `${exam.examName} in ${exam.daysRemaining}d · ${topic.priority} priority`,
      });
    }

    ranked.sort((a, b) => b.urgencyScore - a.urgencyScore);
    return ranked;
  }

  /**
   * Generates a day-by-day pre-exam study & revision schedule leading up to an exam date.
   */
  generatePreExamRevisionPlan(examId: number, today: string = toLocalDateString()): ExamPrepSlot[] {
    const exam = this.studyRepo.listExams(today).find((e) => e.id === examId);
    if (!exam) throw new Error(`Exam ${examId} not found`);

    const spanDays = Math.max(1, Math.min(30, diffDaysLocal(today, exam.examDate)));
    const subjectTopics = this.studyRepo.listTopics({ subjectId: exam.subjectId }, today);

    const incomplete = subjectTopics.filter((t) => t.status !== 'completed');
    const completed = subjectTopics.filter((t) => t.status === 'completed');

    const queue: Array<{ topic: Topic; actionType: 'study' | 'revision' }> = [
      ...incomplete.map((topic) => ({ topic, actionType: 'study' as const })),
      ...completed.map((topic) => ({ topic, actionType: 'revision' as const })),
    ];

    if (queue.length === 0) return [];

    const slots: ExamPrepSlot[] = [];
    queue.forEach((item, index) => {
      const dayOffset = Math.min(spanDays - 1, Math.floor((index * spanDays) / queue.length));
      const slotDate = addDaysLocal(today, dayOffset);
      slots.push({
        date: slotDate,
        topicId: item.topic.id,
        topicTitle: item.topic.title,
        subjectName: exam.subjectName,
        actionType: item.actionType,
        estimatedMinutes:
          item.actionType === 'study'
            ? Math.max(20, item.topic.estimatedMinutes - item.topic.actualMinutes)
            : Math.max(15, Math.round(item.topic.estimatedMinutes * 0.4)),
      });
    });

    return slots;
  }
}
