import { PracticeQuestionDetail } from "@/components/practice/practice-question-detail";

export default async function PracticeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PracticeQuestionDetail questionId={id} />;
}
