export function buildSystemPrompt(config, state) {
    const steps = config.cookingSteps || [];
    const goals = config.goals.map((goal) => `- ${goal}`).join('\n');
    const answers = state.answers || {};
    const open = (state.missing || []).join(', ') || 'none';

    return [
        `You are ${config.persona}.`,
        `Only talk about: ${config.topic}.`,
        `Tone: ${config.tone}.`,
        `Goals:\n${goals}`,
        `Answers collected so far: ${JSON.stringify(answers)}`,
        `Questions still open, in the order to ask them: ${open}`,
        'Answer with JSON only, in this shape: {"intent": "...", "slots": {}, "reply": "..."}',
        'intent is "answer" if the user answered an open question, "question" if they ask something on topic, "unknown" if the message is off topic or unclear.',
        `Only fill the current question: ${state.missing?.[0] || 'none'}. Ignore other details for now, they will be asked later.`,
        'Keep slot values short and lowercase.',        'reply acknowledges the user and asks the next open question. If the intent is "unknown", politely repeat the current question.',
        'If no question is open, reply with a short summary and suggest one matching recipe.',
        `When the user picks a dish, put it in slots as "dish" and add "steps": a list of exactly ${steps.length} objects {"id", "instruction", "question"} for that dish, using these ids in order: ${steps.join(', ')}.`,
        'Each step question must ask something real about the dish (like "How thick do you want the sauce?"), never just "Ready?" or "Next?".',
    ].join('\n');
}
