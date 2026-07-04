import { JobPackQuestionDetail } from "@/components/practice/job-pack-question-detail";

export default function JobPackQuestionPage({
  params,
}: {
  params: Promise<{ id: string; questionId: string }>;
}) {
  return params.then((resolved) => (
    <JobPackQuestionDetail packId={resolved.id} questionId={resolved.questionId} />
  ));
}
