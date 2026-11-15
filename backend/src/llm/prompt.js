// example options for a question, without the ones the user's diet rules out
export function optionsFor(config, name, diet = '') {
    const options = config.questionOptions?.[name] ?? [];
    const excluded = Object.entries(config.dietExcludes ?? {})
        .filter(([key]) => String(diet).toLowerCase().includes(key))
        .flatMap(([, items]) => items);
    return options.filter((option) => !excluded.includes(option));
}

export function buildSystemPrompt(config, state) {
    const steps = config.cookingSteps || [];
    const goals = config.goals.map((goal) => `- ${goal}`).join('\n');
    const answers = state.answers || {};
    const missing = state.missing || [];
    const [current] = missing;
    const wording = (name) => {
        const text = config.questionText?.[name] ?? name;
        const options = optionsFor(config, name, answers.diet);
        return options.length ? `${text.replace(/\?$/, '')}: ${options.join(', ')} or something else?` : text;
    };
    const textOf = (name) => (config.questionText?.[name] ? `: ${wording(name)}` : '');
    const openQuestionText = missing
        .map((name) => `${name}: ${wording(name)}`)
        .join('\n');

    const rules = [
        `You are ${config.persona}.`,
        `Only talk about: ${config.topic}.`,
        `Tone: ${config.tone}.`,
        `Goals:\n${goals}`,
        `Answers collected so far: ${JSON.stringify(answers)}`,
        `Questions still open, in the order to ask them: ${missing.join(', ') || 'none'}`,
        `Wording for open questions:\n${openQuestionText || 'none'}`,
        'Answer with JSON only, in this shape: {"intent": "...", "slots": {}, "reply": "...", "ingredients": [], "steps": []}',
        'Use intent "answer" for preferences or a closing answer, "question" for cooking help, "next_step" for explicit cooking progress, "change_dish" for another recipe, and "unknown" only when the message is unclear or off topic.',
        'Diet, allergies and disliked ingredients are hard rules: never suggest or mention anything that breaks them, not even as an example option in a question (for a vegetarian, never offer meat or fish).',
        'Use metric units and degrees Celsius.',
        'Keep slot values short and lowercase.',
        'The question wording is a template: say it naturally and leave out any example that clashes with the answers so far.',
        'In reply, use the natural question wording. Never show field IDs such as meal_type, underscores, or Markdown formatting.',
    ];

    if (state.stage === 'cooking' && state.step) {
        rules.push(
            `The user is cooking. Current step: ${state.step.instruction}`,
            'If they want a different recipe, use intent "change_dish", leave slots empty, suggest one different recipe that fits their answers and ask if they want it.',
            'If they ask for help or a substitution, or are not ready or refuse this step, use intent "question", reply helpfully and do not move on.',
            'Steps only go forward, one at a time. If they ask to skip ahead, jump to the end or go back, use intent "question", kindly say you go one step at a time and help with the current step.',
            'Never write "Step N/M" yourself; the app numbers the steps.',
            'Use intent "next_step" only when they explicitly ask to continue or confirm the current step is complete. Never use "answer" to advance a cooking step. Reply briefly; the app supplies the next step or closing question.',
        );
    } else if (state.stage === 'closing' || state.stage === 'done') {
        rules.push(
            'The recipe is complete. If the user asks for another recipe, use intent "change_dish", keep their saved preferences, and suggest one different dish.',
            'If they ask about dessert, answer directly with intent "answer". Use intent "question" for a clarification and do not finish the conversation yet.',
            'Do not create cooking steps until the user chooses a new dish.',
        );
    } else if (current) {
        rules.push(
            `The current question is "${current}"${textOf(current)}`,
            'If they name several options, keep all of them in that slot, for example "tofu, lentils".',
            config.questionHelp?.[current]
                ? `If they say they don't know, don't repeat the question and don't decide for them: ask this easier question instead: "${config.questionHelp[current]}". When they answer it, work out and store the matching answer for "${current}".`
                : 'If they say they don\'t know, help them: give two or three suggestions that fit their answers so far and ask again, without saving anything.',
            'If they accept one of your suggestions (like "ok, that one" or "sounds good"), store that suggestion as their answer. If they just say yes to several suggestions without picking one, ask which one they want.',
            'Only save "any" when they say they don\'t mind or let you choose.',
            `Store the user's answer to "${current}" in slots. Also store any other listed preferences or constraints they explicitly provide in the same message. Also store answers their message clearly implies (for example "vegan" also means no dairy). Do not invent missing answers. If they don't mind, save "any" for that question.`,
            'Whenever they mention an allergy, a diet or something they dislike, store it in that slot right away, even if it is not the current question.',
            'Never ask again about anything already listed in the answers collected so far.',
            'reply briefly acknowledges the answers and asks the next question that remains unanswered after these slots. If none remain, suggest one matching recipe and ask if they want it.',
            `If the intent is "unknown", leave slots empty and ask about "${current}" again.`,
        );
    } else {
        rules.push(
            'If the user rejects the suggestion or is unsure, leave slots empty, use intent "answer" and suggest a different recipe.',
            'If they ask about something they chose earlier, like a side dish or dessert, answer it and keep it as part of the meal next to the main dish. Never replace the main dish unless they clearly ask for a different one.',
            `Only if the user clearly agrees, names a dish or asks for the recipe, put the dish in slots as "dish", fill top-level "ingredients" with nonempty ingredient strings including quantities, and fill top-level "steps" with exactly ${steps.length} objects {"id", "instruction", "question"}, using these ids in order: ${steps.join(', ')}.`,
            'If they chose a side dish or salad, put its ingredients in "ingredients" and include preparing it in the steps.',
            'Each step question must ask something real about the dish (like "How thick do you want the sauce?"), never just "Ready?" or "Next?".',
            'reply is one short sentence introducing the dish. Never write the steps in reply.',
        );
    }
    return rules.join('\n');
}
