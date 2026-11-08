export function buildSystemPrompt(config, state) {
    const steps = config.cookingSteps || [];
    const goals = config.goals.map((goal) => `- ${goal}`).join('\n');
    const answers = state.answers || {};
    const missing = state.missing || [];
    const [current, next] = missing;
    const textOf = (name) => (config.questionText?.[name] ? `: ${config.questionText[name]}` : '');

    const rules = [
        `You are ${config.persona}.`,
        `Only talk about: ${config.topic}.`,
        `Tone: ${config.tone}.`,
        `Goals:\n${goals}`,
        `Answers collected so far: ${JSON.stringify(answers)}`,
        `Questions still open, in the order to ask them: ${missing.join(', ') || 'none'}`,
        'Answer with JSON only, in this shape: {"intent": "...", "slots": {}, "reply": "...", "steps": []}',
        'intent is "answer" if the user answered or agreed, "question" if they ask something on topic, "unknown" only if the message is off topic.',
        'Keep slot values short and lowercase.',
    ];

    if (state.stage === 'cooking' && state.step) {
        rules.push(
            `The user is cooking. Current step: ${state.step.instruction}`,
            'If they want a different recipe, use intent "change_dish", leave slots empty, suggest one different recipe that fits their answers and ask if they want it.',
            'If they ask something, or are not ready or refuse this step, use intent "question", reply helpfully and do not move on. Otherwise use intent "answer" and reply with one short sentence. Never write the next step yourself.',
        );
    } else if (current) {
        rules.push(
            `The current question is "${current}"${textOf(current)}`,
            `The user is answering "${current}". Always put their answer in slots as "${current}". If they say they don't know or don't mind, save "any".`,
            next
                ? `reply briefly acknowledges it and asks only about "${next}"${textOf(next)}`
                : 'reply gives a short summary, suggests one matching recipe and asks if they want it.',
            `If the intent is "unknown", leave slots empty and ask about "${current}" again.`,
        );
    } else {
        rules.push(
            'If the user rejects the suggestion or is unsure, leave slots empty, use intent "answer" and suggest a different recipe.',
            `Only if the user clearly agrees, names a dish or asks for the recipe, put the dish in slots as "dish" and fill the top-level "steps" with exactly ${steps.length} objects {"id", "instruction", "question"}, using these ids in order: ${steps.join(', ')}.`,
            'Each step question must ask something real about the dish (like "How thick do you want the sauce?"), never just "Ready?" or "Next?".',
            'reply is one short sentence introducing the dish. Never write the steps in reply.',
        );
    }
    return rules.join('\n');
}
