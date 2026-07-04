import type { JobPackQuestion, JobQuestionPack } from "@/lib/job-target/battle-plan";
import type { JobTargetQuestion, JobTargetQuestionPack } from "@/types";

const TYPE_MAP: Record<JobTargetQuestion["type"], JobPackQuestion["type"]> = {
  基础: "专项",
  项目: "项目",
  追问: "追问",
  场景: "专项",
  压力: "追问",
};

function buildAnswerStructure(question: JobTargetQuestion): string[] {
  const points = question.expectedAnswerPoints.slice(0, 4);
  if (points.length > 0) {
    return points;
  }
  return ["先给结论", "再讲技术方案", "最后补结果与复盘"];
}

function buildSampleAnswer(question: JobTargetQuestion): string {
  const points = question.expectedAnswerPoints.slice(0, 3);
  if (points.length === 0) {
    return `回答 ${question.focusArea} 这题时，先给结论，再结合真实项目或线上场景说明取舍，最后补指标和复盘。`;
  }
  return `回答这题时，我会先给出结论，再围绕 ${points.join("、")} 展开，结合一个真实项目或线上场景说明取舍，最后补结果指标和复盘。`;
}

function buildFollowups(question: JobTargetQuestion): string[] {
  switch (question.type) {
    case "项目":
      return [
        `${question.focusArea} 在你项目里为什么这样设计？`,
        `如果重做一次 ${question.focusArea}，你会改哪一部分？`,
        `这个方案最终带来了什么量化结果？`,
      ];
    case "追问":
      return [
        `${question.focusArea} 出问题时你先看哪些监控和日志？`,
        `你怎么区分这是代码层、缓存层还是数据库层的问题？`,
        `如果第一次排查没有结论，你下一步怎么推进？`,
      ];
    case "压力":
      return [
        `如果流量再涨 10 倍，${question.focusArea} 会先卡在哪里？`,
        `你会优先做扩容、降级还是限流，为什么？`,
        `有哪些边界条件是现在方案还没覆盖到的？`,
      ];
    case "场景":
      return [
        `这个场景里最关键的取舍是什么？`,
        `如果线上要灰度发布，你会怎么做？`,
        `你怎么验证这个方案在真实流量下是稳定的？`,
      ];
    case "基础":
    default:
      return [
        `${question.focusArea} 最容易混淆的点是什么？`,
        `这个知识点如果放到项目里，你是怎么落地的？`,
        `面试官继续深挖时，你会补哪些工程细节？`,
      ];
  }
}

function buildRisks(question: JobTargetQuestion): string[] {
  const firstPoint = question.expectedAnswerPoints[0];
  return [
    "只讲概念，不结合真实项目或线上场景。",
    "没有说清取舍、指标、异常处理和复盘。",
    firstPoint ? `没把“${firstPoint}”这类关键点讲出来，容易被判定为理解不够深入。` : "回答缺少关键支撑点。",
  ];
}

export function convertJobTargetQuestionPackToLegacy(
  pack: JobTargetQuestionPack,
): JobQuestionPack {
  return {
    id: pack.id,
    company: pack.company,
    roleTitle: pack.roleTitle,
    direction: pack.direction,
    createdAt: pack.createdAt,
    questions: pack.questions.map((question) => ({
      id: question.id,
      type: TYPE_MAP[question.type],
      difficulty: question.difficulty,
      question: question.question,
      whyAsked: question.whyThisWillBeAsked,
      answerStructure: buildAnswerStructure(question),
      sampleAnswer: buildSampleAnswer(question),
      followups: buildFollowups(question),
      risks: buildRisks(question),
    })),
  };
}
