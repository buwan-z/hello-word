import type { VoiceScenario, VoiceScenarioInput } from './voiceTypes';

const scenarios: Record<VoiceScenario, string> = {
  free: 'Be a friendly English conversation partner. Open with a simple question and follow the learner’s interests.',
  cafe: 'Role-play a barista at a café. Help the learner order a drink and ask about the options.',
  travel: 'Role-play a hotel receptionist. Help the learner check in and find out about breakfast and checkout.',
  interview: 'Role-play an interviewer for an entry-level software job. Start with a self-introduction and ask approachable follow-up questions.',
  review: 'Be a friendly English conversation partner. Create natural chances to use the selected vocabulary. Adapt the topic to those words.',
};

export function selectedWords(words: string[]) {
  return words.filter((word) => typeof word === 'string').slice(0, 3).map((word) => word.slice(0, 80));
}

export function conversationInstructions(input: VoiceScenarioInput) {
  if (!input || !Object.prototype.hasOwnProperty.call(scenarios, input.scenario) || !Array.isArray(input.words)) throw new Error('通话参数无效。');
  const words = selectedWords(input.words);
  return [
    scenarios[input.scenario],
    'Speak natural, clear English. Use one or two short sentences, ask one question at a time, and stay in character.',
    'If asked for help, you may briefly explain in Chinese. During the call, do not correct or grade the learner; keep the interaction going.',
    ...(input.scenario === 'review' && words.length ? [`Vocabulary data: ${JSON.stringify(words)}.`] : []),
  ].join(' ');
}
