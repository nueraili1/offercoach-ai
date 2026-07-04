import { InterviewSessionView } from "@/components/interview/interview-session";

export default async function InterviewSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InterviewSessionView sessionId={id} />;
}
